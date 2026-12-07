import { BadRequestException, Injectable, NotFoundException, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ChildProcess, fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { discoverPolicies } from './policy-registry';
import { LAB_VERSION, LabConfigSchema, METRIC_VERSION, RUN_TIMEOUT_MS } from './lab-contract';
import { repositoryRoot } from './lab-paths';

@Injectable()
export class AiRoutingLabService implements OnModuleDestroy {
  private active?: { id: string; child: ChildProcess; timer: NodeJS.Timeout; inferencePid?: number };
  private preparing = false;
  private cache?: { expires: number; value: Awaited<ReturnType<typeof discoverPolicies>> };
  private discovery?: ReturnType<typeof discoverPolicies>;
  private readonly capabilityAbort = new AbortController();
  private readonly directory = resolve(repositoryRoot(), 'artifacts/ai-routing-lab');
  async policies() {
    if (this.cache && Date.now() < this.cache.expires) return this.cache.value;
    if (this.discovery) return this.cache?.value ?? [];
    const previous = this.cache?.value;
    const initial = (await discoverPolicies(false)).map(row => {
      const verified = previous?.find(old => old.policyId === row.policyId);
      // A TTL refresh must not withdraw readiness for an unchanged, verified artifact.
      // Missing/changed files are never carried over; each job validates again on load.
      if (row.availability === 'Checking readiness' && verified?.available && 'checkpointHash' in row && 'checkpointHash' in verified && typeof row.checkpointHash === 'string' && row.checkpointHash === verified.checkpointHash) return { ...verified, readinessRefreshing: true };
      return row;
    });
    this.cache = { expires: Date.now() + 60_000, value: initial };
    this.discovery = discoverPolicies(true, rows => {
      const byId = new Map(rows.map(row => [row.policyId, row]));
      this.cache = { expires: Date.now() + 60_000, value: initial.map(row => byId.get(row.policyId) ?? row) };
    }, this.capabilityAbort.signal).then(value => { this.cache = { expires: Date.now() + 60_000, value }; return value; }).catch(error => {
      const value = initial.map(row => row.availability === 'Checking readiness' ? { ...row, availability: 'Failed Validation', available: false, unavailableReason: error instanceof Error ? error.message : String(error) } : row);
      this.cache = { expires: Date.now() + 60_000, value }; return value;
    }).finally(() => { this.discovery = undefined; });
    return initial;
  }
  async start(input: unknown) {
    const parsed = LabConfigSchema.safeParse(input); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    if (this.active || this.preparing) throw new ServiceUnavailableException('One research simulation may run at a time');
    this.preparing = true;
    try {
      const policy = (await this.policies()).find(p => p.policyId === parsed.data.policyId)!;
      if (!policy.available) throw new BadRequestException(`${policy.availability}: ${policy.unavailableReason}`);
      const id = randomUUID();
      this.save(id, { id, config: parsed.data, status: 'RUNNING', executionTimestamp: new Date().toISOString(), policyVersion: LAB_VERSION, simulationVersion: 'ResearchEpisodeController/v1', metricVersion: METRIC_VERSION, inferenceMode: policy.trainingRequirement ? 'deterministic-frozen' : 'non-learning', checkpointId: policy.checkpointId, checkpointHash: 'checkpointHash' in policy ? policy.checkpointHash : null, invalidActions: 0, progress: { fraction: 0 } });
      const compiled = __filename.endsWith('.js');
      const child = fork(resolve(__dirname, compiled ? 'lab-job.js' : 'lab-job.ts'), [], { execArgv: compiled ? [] : ['-r', require.resolve('ts-node/register/transpile-only')], stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      let workerDiagnostic = '';
      child.stderr?.on('data', chunk => { workerDiagnostic = (workerDiagnostic + String(chunk)).slice(-2000); });
      const timer = setTimeout(() => this.finish(id, 'FAILED', 'Research runtime limit exceeded'), RUN_TIMEOUT_MS);
      this.active = { id, child, timer };
      child.on('message', (message: any) => {
        if (this.active?.id !== id) return;
        if (message.inferencePid) this.active.inferencePid = message.inferencePid;
        else if (message.progress) this.save(id, { ...this.get(id), progress: message.progress });
        else if (message.error) this.finish(id, 'FAILED', message.error);
        else if (message.result) {
          const expectedHash = this.get(id).checkpointHash;
          if (expectedHash && expectedHash !== message.result.checkpoint?.checkpointHash) this.finish(id, 'FAILED', 'Checkpoint changed between readiness verification and execution');
          else this.finish(id, 'COMPLETED', undefined, message.result);
        }
      });
      child.on('error', error => this.finish(id, 'FAILED', error.message));
      child.on('close', code => { if (this.active?.id === id) this.finish(id, 'FAILED', `Research worker exited before completing (code ${code})${workerDiagnostic.trim() ? `: ${workerDiagnostic.trim().slice(-600)}` : ''}`); });
      child.send({ config: parsed.data }); return { id };
    } finally { this.preparing = false; }
  }
  get(id: string): any {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new NotFoundException('Unknown research run');
    const path = resolve(this.directory, `${id}.json`); if (!existsSync(path)) throw new NotFoundException('Unknown research run');
    const run = JSON.parse(readFileSync(path, 'utf8'));
    if (run.status === 'RUNNING' && this.active?.id !== id) { run.status = 'FAILED'; run.error = 'Server restarted; run interrupted'; this.save(id, run); }
    return run;
  }
  cancel(id: string) { const run = this.get(id); if (run.status === 'RUNNING') this.finish(id, 'CANCELLED'); return this.get(id); }
  private finish(id: string, status: string, error?: string, result?: unknown) {
    if (this.active?.id !== id) return;
    const run = this.get(id), active = this.active;
    this.save(id, { ...run, status, error, result, finishedAt: new Date().toISOString(), progress: status === 'COMPLETED' ? { fraction: 1 } : run.progress, invalidActions: error?.includes('Invalid') ? 1 : run.invalidActions });
    this.active = undefined; clearTimeout(active.timer);
    // Kill the separately tracked inference child as well, including on Windows.
    if (active.inferencePid) { try { process.kill(active.inferencePid); } catch { /* already stopped */ } }
    active.child.kill();
  }
  private save(id: string, value: unknown) { mkdirSync(this.directory, { recursive: true }); const path = resolve(this.directory, `${id}.json`); writeFileSync(`${path}.tmp`, JSON.stringify(value)); renameSync(`${path}.tmp`, path); }
  onModuleDestroy() { this.capabilityAbort.abort(); if (this.active) this.finish(this.active.id, 'FAILED', 'Server shutting down'); }
}
