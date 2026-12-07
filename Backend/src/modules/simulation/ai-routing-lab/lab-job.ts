import { runPairedLab } from './lab-runner';
const abort = new AbortController();
const sendTerminal = (message: unknown) => new Promise<void>((resolve, reject) => {
  if (!process.send || !process.connected) { reject(new Error('Research parent disconnected')); return; }
  process.send(message, error => error ? reject(error) : resolve());
});
process.on('message', async (message: any) => {
  if (message.cancel) { abort.abort(); return; }
  try { const result = await runPairedLab(message.config, progress => process.send?.({ progress }), abort.signal); await sendTerminal({ result }); }
  catch (error) { if (process.connected) await sendTerminal({ error: error instanceof Error ? error.message : String(error) }); }
  finally { if (process.connected) process.disconnect(); }
});
