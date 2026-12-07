import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { CONFIG, ROOT, OUTPUT, QUALIFICATION } from './protocol';
export const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
export const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
export const save = (name: string, v: unknown) => writeFileSync(resolve(OUTPUT, name), JSON.stringify(v, null, 2) + '\n');
export function filesUnder(dir: string): string[] { return readdirSync(dir).flatMap(n => { const p = resolve(dir, n); return statSync(p).isDirectory() ? filesUnder(p) : [p]; }); }
export function verifyEntries(entries: Array<{ path: string; sha256: string }>) {
  for (const f of entries) if (!existsSync(resolve(ROOT, f.path)) || sha(readFileSync(resolve(ROOT, f.path))) !== f.sha256) throw new Error(`STOP: protected/locked hash mismatch ${f.path}`);
}
export function verifyProtected() {
  const protectedManifest = read(resolve(QUALIFICATION, 'protected-before.json'));
  const delivered = read(resolve(QUALIFICATION, 'delivery-manifest.json'));
  verifyEntries(protectedManifest.files); verifyEntries(delivered.files);
  return { oldFiles: protectedManifest.files.length, qualifiedFiles: delivered.files.length, changed: 0 };
}
export function verifyLock() {
  const lock = read(resolve(OUTPUT, 'lock.json'));
  verifyEntries(lock.sources);
  if (lock.configHash !== sha(JSON.stringify(CONFIG))) throw new Error('STOP: runtime config not locked');
  return lock;
}
export function createLock() {
  mkdirSync(OUTPUT, { recursive: true });
  if (existsSync(resolve(OUTPUT, 'lock.json')) || existsSync(resolve(OUTPUT, 'run-ledger.jsonl'))) throw new Error('STOP: refusing to replace lock or run ledger');
  const started = process.cpuUsage();
  const protection = verifyProtected();
  const registry = read(resolve(QUALIFICATION, 'seed-registry.json'));
  if (JSON.stringify(registry.roles.development) !== JSON.stringify(CONFIG.seeds) || registry.roles.holdout.some((s: number) => CONFIG.seeds.includes(s))) throw new Error('STOP: seed split mismatch');
  const files = [...filesUnder(__dirname), ...filesUnder(resolve(__dirname, '../prearrival-routing-qualification')),
    resolve(QUALIFICATION, 'revised-experiment-design.md'), resolve(QUALIFICATION, 'seed-registry.json'), resolve(QUALIFICATION, 'delivery-manifest.json'),
    resolve(ROOT, 'Backend/src/modules/simulation/prearrival-research/arrival-input.ts'), resolve(ROOT, 'Backend/src/modules/simulation/prearrival-research/simulator.ts'),
    resolve(ROOT, 'Backend/src/modules/simulation/benchmark/benchmark-scenario.generator.ts'), resolve(ROOT, 'Backend/src/modules/simulation/engine/rng.ts'),
    resolve(ROOT, 'Backend/tsconfig.json'), resolve(ROOT, 'Backend/package.json'),
    ...filesUnder(resolve(ROOT, 'Backend/src/modules/routing/strategies')).filter(p => !p.endsWith('.spec.ts'))];
  const sources = [...new Set(files)].map(p => ({ path: relative(ROOT, p).replaceAll('\\', '/'), sha256: sha(readFileSync(p)) }));
  save('experiment-config.json', CONFIG);
  const cpu = process.cpuUsage(started);
  save('lock.json', { date: '2026-11-02', stage: 'DEVELOPMENT_ONLY', configHash: sha(JSON.stringify(CONFIG)), sources, protection,
    lockPreparationCpuSeconds: (cpu.user + cpu.system) / 1e6, developmentRunsAtLock: 0, generatedHoldoutInputs: 0, holdoutOutcomes: 0,
    preOutcomeStatisticalValidation: read(resolve(OUTPUT, 'statistics-self-check.json')), authorization: 'User approved development only, seeds 1832000001–1832000010, 6720 runs. Holdout blocked.' });
  console.log('Locked development protocol, sources and split; no efficacy run executed');
}
if (require.main === module) createLock();
