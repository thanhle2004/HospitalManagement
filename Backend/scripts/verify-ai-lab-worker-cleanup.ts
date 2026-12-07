import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { InferenceWorker } from '../src/modules/simulation/ai-routing-lab/inference-worker';
import { repositoryRoot } from '../src/modules/simulation/ai-routing-lab/lab-paths';

async function main() {
  if (process.argv.includes('--parent-fixture')) {
    const worker = new InferenceWorker(); await worker.start('CANDIDATE_PPO');
    process.send?.({ ready: true }); return; // Open worker pipes keep this fixture alive.
  }
  const child = fork(__filename, ['--parent-fixture'], { execArgv: ['-r', require.resolve('ts-node/register/transpile-only')], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  let inferencePid: number | undefined;
  try {
    await new Promise<void>((done, reject) => {
      const timer = setTimeout(() => reject(new Error('Parent cleanup fixture startup timeout')), 90_000);
      child.on('message', (message: any) => { if (message.inferencePid) inferencePid = message.inferencePid; if (message.ready) { clearTimeout(timer); done(); } });
      child.on('error', error => { clearTimeout(timer); reject(error); });
      child.on('exit', code => { if (code) { clearTimeout(timer); reject(new Error(`Parent cleanup fixture failed (${code})`)); } });
    });
    if (!inferencePid) throw new Error('Inference PID was not tracked');
    child.kill('SIGKILL');
    const started = Date.now(); let alive = true;
    while (alive && Date.now() - started < 5000) {
      await new Promise(resolve => setTimeout(resolve, 100));
      try { process.kill(inferencePid, 0); } catch { alive = false; }
    }
    if (alive) throw new Error('Orphaned inference process survived parent loss');
    const output = resolve(repositoryRoot(), 'artifacts/ui-ai-2'); mkdirSync(output, { recursive: true });
    writeFileSync(resolve(output, 'worker-cleanup.json'), JSON.stringify({ status: 'PASS', forcedParentTermination: true, inferenceProcessExited: true, cleanupMs: Date.now() - started, trainingExecuted: false }, null, 2));
    console.log('Forced parent termination: Python worker exited without an orphan');
  } finally {
    child.kill(); if (inferencePid) { try { process.kill(inferencePid); } catch { /* already exited */ } }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
