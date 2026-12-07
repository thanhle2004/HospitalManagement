import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

export const OUTPUT = resolve(__dirname, '../../../../../docs/benchmark-results/prearrival-routing-qualification');
export const ROOT = resolve(__dirname, '../../../../..');
export const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
export const save = (name: string, value: unknown) => writeFileSync(resolve(OUTPUT, name), JSON.stringify(value, null, 2) + '\n');
interface Protected { path: string; sha256: string; bytes: number; }
export function protectedFiles(): Protected[] { return JSON.parse(readFileSync(resolve(OUTPUT, 'protected-before.json'), 'utf8')).files; }
export function verifyProtected() {
  const files = protectedFiles(), failures: string[] = [];
  for (const f of files) if (!existsSync(resolve(ROOT, f.path)) || sha(readFileSync(resolve(ROOT, f.path))) !== f.sha256) failures.push(f.path);
  if (failures.length) throw new Error(`Protected content changed: ${failures.join(', ')}`);
  return { filesChecked: files.length, bytesChecked: files.reduce((n, f) => n + f.bytes, 0), changed: failures };
}
export function prepare() {
  mkdirSync(OUTPUT, { recursive: true });
  if (existsSync(resolve(OUTPUT, 'seed-registry.json'))) throw new Error('Registry already frozen');
  const pool = (start: number, n: number) => Array.from({ length: n }, (_, i) => start + i);
  const roles = { fixtures: pool(1831000001, 10), pilot: pool(1831100001, 12), development: pool(1832000001, 10), holdout: pool(1833000001, 30) };
  const proposed = new Set(Object.values(roles).flat()), sources: Array<{ path: string; sha256: string }> = [], used = new Set<number>();
  const collisions: string[] = [];
  for (const f of protectedFiles()) {
    // Scan identities in every protected filename, but never open holdout outcomes or large traces.
    const pathNumbers = f.path.match(/\d{5,10}/g) ?? [];
    for (const n of pathNumbers) { used.add(Number(n)); if (proposed.has(Number(n))) collisions.push(f.path); }
    const textSource = /\.(ts|py|md|json|jsonl|csv|txt)$/i.test(f.path) &&
      (/\.(ts|py|md)$/i.test(f.path) || /(?:seed|config|manifest|reservation|preregistration)/i.test(f.path)) &&
      !/(?:traces|verified-runs|inputs|holdout-results|development-results|confirmation-results)/i.test(f.path);
    if (!textSource) continue;
    const bytes = readFileSync(resolve(ROOT, f.path));
    sources.push({ path: f.path, sha256: sha(bytes) });
    for (const n of bytes.toString('utf8').match(/\b\d{5,10}\b/g) ?? []) { used.add(Number(n)); if (proposed.has(Number(n))) collisions.push(f.path); }
  }
  if (collisions.length) throw new Error(`Seed collision: ${collisions.join(',')}`);
  const config = { version: 'qualification-only-v1', fixtureInvocationCap: 100, pilotRunCap: 24,
    pilotPatients: 100, fixturePatientsMax: 6, cpuSecondsCap: 1800, maxRssBytesCap: 2 * 1024 ** 3, artifactBytesCap: 250 * 1024 ** 2,
    fullDesignRuns: 26880, fullCpuHoursCap: 8, efficacyExecutionAllowed: false,
    ordering: 'completion/checkin/arrival, insertion ties (A_READY completion ties by room index); patient-index routing; room-index start; zero delay synchronous',
    pilot: [
      ...['SYSTEM', 'SHORTEST_QUEUE', 'ROUND_ROBIN', 'LEAST_UTILISED', 'RANDOM'].map((algorithm, i) => ({ pair: i, algorithm, left: 'B_PREARRIVAL', right: 'B_PREARRIVAL', delay: 'S3', workflow: ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'][i % 3], profile: i % 2 ? 'HETEROGENEOUS' : 'HOMOGENEOUS', interval: [10, 150, 450, 600][i % 4] })),
      ...['SYSTEM', 'SHORTEST_QUEUE', 'ROUND_ROBIN', 'LEAST_UTILISED', 'RANDOM'].map((algorithm, i) => ({ pair: i + 5, algorithm, left: 'A_FIFO', right: 'B_PREARRIVAL', delay: 'S0', workflow: ['PARTIAL', 'SEQUENTIAL', 'INDEPENDENT'][i % 3], profile: i % 2 ? 'HOMOGENEOUS' : 'HETEROGENEOUS', interval: [600, 450, 150, 10][i % 4] })),
      { pair: 10, algorithm: 'ROUND_ROBIN', left: 'A_READY', right: 'A_READY', delay: 'S0', workflow: 'SEQUENTIAL', profile: 'HOMOGENEOUS', interval: 10 },
      { pair: 11, algorithm: 'SYSTEM', left: 'C_NO_COMMITMENTS', right: 'C_NO_COMMITMENTS', delay: 'S1', workflow: 'PARTIAL', profile: 'HETEROGENEOUS', interval: 150 },
    ] };
  save('seed-audit.json', { method: 'All protected filenames plus source/report text and seed/config/manifest/reservation metadata; numeric-token collision screening. No reserved outcome payloads opened.',
    protectedFileCount: protectedFiles().length, sources, numericTokensExcluded: [...used].sort((a, b) => a - b), collisions,
    limits: 'Conservative numeric token superset; executable/generated seed expressions and off-repository runs cannot be exhaustively certified. Existing reservations remain protected and are not reassigned.' });
  save('seed-registry.json', { roles, mapping: 'Each role seed is crossed with every efficacy cell; pilot pair i uses pilot[i]; fixture seed indices are reused only in correctness fixtures.',
    status: { fixtures: 'qualified use only', pilot: 'qualification only', development: 'RESERVED_NOT_EXECUTED', holdout: 'RESERVED_NO_INPUTS_NO_OUTCOMES' },
    auditSha256: sha(readFileSync(resolve(OUTPUT, 'seed-audit.json'))), config: 'qualification-config.json' });
  save('qualification-config.json', config);
  save('preparation.json', { protected: verifyProtected(), registrySha256: sha(readFileSync(resolve(OUTPUT, 'seed-registry.json'))), configSha256: sha(readFileSync(resolve(OUTPUT, 'qualification-config.json'))), newHoldoutInputs: 0, newHoldoutOutcomes: 0 });
  console.log('Prepared protected seed registry and qualification-only configuration');
}
if (require.main === module) prepare();
