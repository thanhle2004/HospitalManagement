import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { DELAYS, makeInput, POLICIES, Result, simulate, VERSION } from './simulator';

export const PRIMARY = ['physicalWaitSeconds', 'p95PhysicalWaitSeconds', 'readyToServiceSeconds', 'losSeconds', 'throughputPerHour', 'utilizationPct'] as const;
export const CONFIG = { version: VERSION, patientCount: 100, seeds: Array.from({ length: 30 }, (_, i) => 20261001 + i),
  workflows: ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const, profiles: ['HOMOGENEOUS', 'HETEROGENEOUS'] as const, delays: DELAYS, policies: POLICIES,
  delaySeconds: { S0: [0, 0], S1: [30, 60], S2: [120, 300], S3: [300, 900], S4: { components: ['S1', 'S2', 'S3'], probabilities: [1 / 3, 1 / 3, 1 / 3] } },
  measurementWindow: 'first visit arrival through last visit completion; full drain; no warmup',
  eventOrder: 'time, COMPLETE/CHECKIN/ARRIVAL, insertion; route by patient index after batch; zero-delay check-in synchronous; start FIFO rooms after routing',
  percentile: 'nearest rank ceil(0.95*n)-1', delta: 'B-A', ci: 'two-sided Student-t df=29, critical=2.045229642132703',
};
export type Row = Omit<Result, 'events' | 'records' | 'decisions'>;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
export function statistics(a: number[], b: number[], higherBetter = false) {
  if (a.length !== 30 || b.length !== 30) throw new Error('Requires 30 paired seeds');
  const sd = (xs: number[]) => Math.sqrt(xs.reduce((n, x) => n + (x - mean(xs)) ** 2, 0) / (xs.length - 1));
  const d = b.map((x, i) => x - a[i]), delta = mean(d), half = 2.045229642132703 * sd(d) / Math.sqrt(d.length);
  return { meanA: mean(a), sdA: sd(a), meanB: mean(b), sdB: sd(b), meanDelta: delta, sdDelta: sd(d), percentageDifference: mean(a) === 0 ? (mean(b) === 0 ? 0 : null) : 100 * delta / mean(a),
    ci95Low: delta - half, ci95High: delta + half, n: d.length,
    bWins: d.filter(x => higherBetter ? x > 1e-9 : x < -1e-9).length, ties: d.filter(x => Math.abs(x) <= 1e-9).length,
    aWins: d.filter(x => higherBetter ? x < -1e-9 : x > 1e-9).length };
}
export function analyze(rows: Row[]) {
  if (rows.length !== 1800) throw new Error(`Expected 1800 runs, got ${rows.length}`);
  const seen = new Set<string>();
  for (const r of rows) {
    const id = [r.workflow, r.processingProfile, r.delay, r.seed, r.policy].join('/');
    if (seen.has(id)) throw new Error('Duplicate experiment key'); seen.add(id);
    if (r.metrics.completedVisits !== 100 || r.metrics.incompleteVisits !== 0 || r.patientCount !== 100 || r.version !== VERSION) throw new Error('Incomplete or invalid run');
    if (Object.values(r.metrics).some(x => !Number.isFinite(x) || x < 0)) throw new Error('Invalid metrics');
  }
  const pairs: object[] = [], aggregate: object[] = [];
  for (const workflow of CONFIG.workflows) for (const processingProfile of CONFIG.profiles) for (const delay of DELAYS) {
    const group = CONFIG.seeds.map(seed => {
      const pair = POLICIES.map(policy => rows.find(r => r.workflow === workflow && r.processingProfile === processingProfile && r.delay === delay && r.seed === seed && r.policy === policy));
      if (!pair[0] || !pair[1] || pair[0].fingerprint !== pair[1].fingerprint) throw new Error('Missing or unpaired input');
      const [a, b] = pair as [Row, Row];
      pairs.push({ version: VERSION, patientCount: 100, workflow, processingProfile, delay, seed, fingerprint: a.fingerprint,
        delta: Object.fromEntries(Object.keys(a.metrics).map(k => [k, b.metrics[k as keyof Row['metrics']] - a.metrics[k as keyof Row['metrics']]])) });
      return [a, b];
    });
    for (const metric of Object.keys(group[0][0].metrics) as (keyof Row['metrics'])[]) aggregate.push({ workflow, processingProfile, delay, metric,
      ...statistics(group.map(x => x[0].metrics[metric]), group.map(x => x[1].metrics[metric]), metric === 'throughputPerHour' || metric === 'utilizationPct') });
  }
  if (pairs.length !== 900) throw new Error('Incorrect pair count');
  return { pairs, aggregate };
}

export function run(output: string) {
  mkdirSync(output, { recursive: true });
  if (existsSync(resolve(output, 'raw-runs.json'))) throw new Error('Refusing to overwrite completed experiment; choose a fresh output directory');
  const save = (name: string, data: unknown) => writeFileSync(resolve(output, name), JSON.stringify(data, null, 2) + '\n');
  save('experiment-config.json', CONFIG);
  mkdirSync(resolve(output, 'traces'), { recursive: true });
  mkdirSync(resolve(output, 'inputs'), { recursive: true });
  const rows: Row[] = []; const behavior: object[] = [];
  for (const workflow of CONFIG.workflows) for (const processingProfile of CONFIG.profiles) for (const delay of DELAYS) {
    for (const seed of CONFIG.seeds) {
      const input = makeInput({ patientCount: 100, workflow, processingProfile, seed }, delay);
      const id = `${workflow}-${processingProfile}-${delay}-${seed}`;
      writeFileSync(resolve(output, 'inputs', `${id}.json.gz`), gzipSync(JSON.stringify(input)));
      const results = POLICIES.map(policy => simulate(input, policy));
      for (const result of results) {
        const { events, records, decisions, ...row } = result; rows.push(row);
        writeFileSync(resolve(output, 'traces', `${id}-${result.policy}.json.gz`), gzipSync(JSON.stringify({ ...row, events, records, decisions })));
      }
      const [a, b] = results;
      const byStep = new Map(b.records.map(r => [`${r.patient}/${r.step}`, r]));
      const differentRoom = a.records.filter(r => r.room !== byStep.get(`${r.patient}/${r.step}`)!.room).length;
      behavior.push({ workflow, processingProfile, delay, seed, matchedPatientStepRoomDisagreementRate: differentRoom / a.records.length });
    }
    console.log(`Completed ${rows.length}/1800: ${workflow}/${processingProfile}/${delay}`);
  }
  const { pairs, aggregate } = analyze(rows);
  save('raw-runs.json', rows); save('paired-differences.json', pairs); save('aggregated-results.json', aggregate); save('policy-behavior.json', behavior);
  const fields = ['version', 'seed', 'workflow', 'processingProfile', 'delay', 'policy', 'patientCount', 'fingerprint', ...Object.keys(rows[0].metrics)];
  writeFileSync(resolve(output, 'raw-runs.csv'), [fields.join(','), ...rows.map(r => fields.map(f => f in r.metrics ? r.metrics[f as keyof Row['metrics']] : r[f as keyof Row]).join(','))].join('\n') + '\n');
  save('execution-summary.json', { completedRuns: rows.length, pairedComparisons: pairs.length, completedVisits: rows.reduce((n, r) => n + r.metrics.completedVisits, 0), failedInvariants: 0, node: process.version,
    platform: process.platform, rawSha256: createHash('sha256').update(readFileSync(resolve(output, 'raw-runs.json'))).digest('hex') });
}
if (require.main === module) run(resolve(process.argv[2] ?? '../docs/benchmark-results/prearrival-research-v1'));
