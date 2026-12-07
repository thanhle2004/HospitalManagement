import test from 'node:test';
import assert from 'node:assert/strict';
import { relativeChange, changeVerdict, numberLabel, reportSections } from '../src/features/ai-routing-lab/presentation.ts';
import { resultMetrics, tradeoffSummary } from '../src/features/ai-routing-lab/result-metrics.ts';
import type { LabResult } from '../src/features/ai-routing-lab/api.ts';

test('shared KPI/chart/table source preserves units, counts and mean-tail tradeoffs', () => {
  const b = { metrics: { averageWaitingTimeMs: 10000, p95WaitingTimeMs: 20000, averageLengthOfStayMs: 30000, throughputPerSimHour: 4, averageRoomUtilizationPct: 50, completedPatientCount: 100 }, completedServiceWaitObservations: 500, invalidActions: 0 } as LabResult;
  const r = { ...b, metrics: { ...b.metrics, averageWaitingTimeMs: 9000, p95WaitingTimeMs: 21000 } };
  assert.equal(resultMetrics[0].get(r), 9); assert.equal(resultMetrics[1].get(r), 21);
  assert.equal(resultMetrics[5].digits, 0); assert.equal(numberLabel(resultMetrics[5].get(b), '', resultMetrics[5].digits), '100');
  assert.match(tradeoffSummary(b, r), /lower mean wait, higher P95 wait/);
  assert.match(tradeoffSummary(b, b), /Decision-level diagnostics/);
  assert.equal(relativeChange(null, 3), null); assert.equal(relativeChange(NaN, 3), null);
  assert.equal(changeVerdict(0, true), 'Unchanged');
});
test('uses SYSTEM as denominator and lower wait as improvement', () => {
  assert.equal(relativeChange(100, 90), -10);
  assert.equal(changeVerdict(relativeChange(100, 90), true), 'Improvement');
  assert.equal(changeVerdict(relativeChange(100, 110), true), 'Degradation');
  assert.equal(changeVerdict(relativeChange(100, 110), false), 'Improvement');
  assert.equal(relativeChange(0, 1), null);
});
test('utilization change does not imply routing improvement', () => {
  assert.equal(changeVerdict(10, null), 'Higher');
  assert.equal(changeVerdict(-10, null), 'Lower');
});
test('report presentation preserves actual source sections without synthesizing findings', () => {
  assert.deepEqual(reportSections('# Phase\n\nIntro\n\n## Verdict\n\n**FAILED**\n\n## Methods\n\nFrozen inference'), [
    { heading: 'Overview', body: 'Intro' }, { heading: 'Verdict', body: '**FAILED**' }, { heading: 'Methods', body: 'Frozen inference' },
  ]);
});
