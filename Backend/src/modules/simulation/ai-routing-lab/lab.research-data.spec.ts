import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { repositoryRoot } from './lab-paths';
import { researchHistory } from './research-history';

/**
 * Validates the recorded research reports and artifacts, which exist only in the
 * full research workspace and are not distributed with the system. Excluded from
 * the default test run; execute with `npm run test:research`. The suite fails
 * (it is never skipped) when the research data is absent.
 */
const REQUIRED_RESEARCH_DATA = ['docs', 'research_rl/artifacts/hospital-lookahead-v1/confirmation-results.json'];

describe('AI Routing Lab recorded research data', () => {
  beforeAll(() => {
    const missing = REQUIRED_RESEARCH_DATA.filter(path => !existsSync(resolve(repositoryRoot(), path)));
    if (missing.length) {
      throw new Error(`Research data is not present in this checkout (missing: ${missing.join(', ')}). This suite requires the full local research workspace.`);
    }
  });

  it('loads actual reports and the unexecuted confirmation record', () => {
    const history = researchHistory();
    expect(history.phases.length).toBeGreaterThanOrEqual(19);
    expect(history.artifacts.find(a => a.source.endsWith('/confirmation-results.json'))?.data).toMatchObject({ status: 'NOT_RUN', authorized: false });
    expect(history.phases.find(p => p.source.includes('6a'))?.content).toContain('NO LOOKAHEAD IMPROVEMENT');
  });

  it('reports the recorded research data as available', () => {
    expect(researchHistory().availability).toMatchObject({ status: 'AVAILABLE', reports: 'AVAILABLE' });
  });
});
