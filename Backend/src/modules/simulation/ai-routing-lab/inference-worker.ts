import { spawn, ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { pythonExecutable, repositoryRoot } from './lab-paths';

export class InferenceWorker {
  private child?: ChildProcessWithoutNullStreams;
  private pending?: { resolve: (value: any) => void; reject: (error: Error) => void; timer: NodeJS.Timeout };
  private buffered?: any;
  private failure?: Error;
  private stderr = '';
  async start(policyId: string) {
    const started = performance.now();
    this.child = spawn(pythonExecutable(), ['-u', resolve(repositoryRoot(), 'research_rl/lab_inference.py'), policyId, `--parent-pid=${process.pid}`], { windowsHide: true });
    process.send?.({ inferencePid: this.child.pid });
    // Bound diagnostics while draining third-party output; this endpoint is Admin-only.
    this.child.stderr.on('data', chunk => { this.stderr = (this.stderr + String(chunk)).slice(-2000); });
    this.child.on('error', (error) => this.fail(error));
    this.child.on('exit', code => this.fail(new Error(`Inference worker exited${code === undefined ? '' : ` (code ${code})`}${this.stderr.trim() ? `: ${this.stderr.trim().slice(-600)}` : ''}`)));
    createInterface({ input: this.child.stdout }).on('line', (line) => {
      try { const value = JSON.parse(line); if (value.error || value.ready === false) { this.fail(new Error(value.error || 'Inference unavailable')); return; }
        if (this.pending) { clearTimeout(this.pending.timer); this.pending.resolve(value); this.pending = undefined; } else this.buffered = value;
      } catch { this.fail(new Error('Invalid inference worker response')); }
    });
    const metadata = await this.receive(60_000);
    return { ...metadata, initializationMs: performance.now() - started };
  }
  async predict(input: unknown): Promise<{ action: number; latencyMs: number; diagnostics?: Record<string, any> }> {
    if (!this.child || this.failure) throw this.failure || new Error('Worker not started');
    const response = this.receive(10_000); this.child.stdin.write(JSON.stringify(input) + '\n'); return response;
  }
  async verifyParameters(): Promise<{ parametersUnchanged: boolean; parameterHash: string }> {
    if (!this.child || this.failure) throw this.failure || new Error('Worker not started');
    const response = this.receive(10_000); this.child.stdin.write('{"command":"verifyParameters"}\n'); return response;
  }
  private receive(timeout: number): Promise<any> {
    if (this.failure) return Promise.reject(this.failure);
    if (this.buffered) { const value = this.buffered; this.buffered = undefined; return Promise.resolve(value); }
    return new Promise((resolve, reject) => { this.pending = { resolve, reject, timer: setTimeout(() => { this.fail(new Error(timeout === 60_000 ? 'Inference startup timeout (60 seconds)' : 'Inference decision timeout (10 seconds)')); this.close(); }, timeout) }; });
  }
  private fail(error: Error) { this.failure = error; if (this.pending) { clearTimeout(this.pending.timer); this.pending.reject(error); this.pending = undefined; } }
  close() { this.fail(new Error('Inference worker closed')); this.child?.kill(); }
}
