import * as childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { InferenceWorker } from './inference-worker';

describe('Frozen inference worker lifecycle', () => {
  function child() { return Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill: jest.fn() }); }
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
  it('kills a worker that exceeds its bounded startup time', async () => {
    jest.useFakeTimers(); const process = child(); jest.spyOn(childProcess, 'spawn').mockReturnValue(process as never);
    const worker = new InferenceWorker(), ready = worker.start('CANDIDATE_PPO');
    const rejection = expect(ready).rejects.toThrow('startup timeout');
    jest.advanceTimersByTime(60_000); await rejection;
    expect(process.kill).toHaveBeenCalled();
  });
  it('reuses a loaded worker, rejects protocol failure and cleans up', async () => {
    const process = child(); const spawn = jest.spyOn(childProcess, 'spawn').mockReturnValue(process as never);
    const worker = new InferenceWorker(); const ready = worker.start('CANDIDATE_PPO');
    process.stdout.write('{"ready":true}\n'); await ready;
    const first = worker.predict({ mask: [1] }); process.stdout.write('{"action":0,"latencyMs":1}\n');
    await expect(first).resolves.toMatchObject({ action: 0 });
    const second = worker.predict({ mask: [1] }); process.stdout.write('{"error":"inference failed"}\n');
    await expect(second).rejects.toThrow('inference failed');
    worker.close(); expect(process.kill).toHaveBeenCalled(); expect(spawn).toHaveBeenCalledTimes(1);
  });
  it('surfaces worker crashes rather than generating a fallback decision', async () => {
    const process = child(); jest.spyOn(childProcess, 'spawn').mockReturnValue(process as never);
    const worker = new InferenceWorker(); const ready = worker.start('INITIAL_PPO'); process.stdout.write('{"ready":true}\n'); await ready;
    const prediction = worker.predict({ mask: [1] }); process.emit('exit', 1);
    await expect(prediction).rejects.toThrow('worker exited'); worker.close();
  });
  it('requests final parameter integrity from the existing frozen worker', async () => {
    const process = child(); jest.spyOn(childProcess, 'spawn').mockReturnValue(process as never);
    const worker = new InferenceWorker(), ready = worker.start('CANDIDATE_VALUE'); process.stdout.write('{"ready":true}\n'); await ready;
    const verification = worker.verifyParameters(); process.stdout.write('{"parametersUnchanged":true,"parameterHash":"same"}\n');
    await expect(verification).resolves.toMatchObject({ parametersUnchanged: true, parameterHash: 'same' }); worker.close();
  });
  it('terminates a decision that exceeds its timeout', async () => {
    jest.useFakeTimers(); const process = child(); jest.spyOn(childProcess, 'spawn').mockReturnValue(process as never);
    const worker = new InferenceWorker(), ready = worker.start('CANDIDATE_PPO'); process.stdout.write('{"ready":true}\n'); await ready;
    const prediction = worker.predict({ mask: [1] }); const rejected = expect(prediction).rejects.toThrow('decision timeout');
    jest.advanceTimersByTime(10_000); await rejected; expect(process.kill).toHaveBeenCalled();
  });
});
