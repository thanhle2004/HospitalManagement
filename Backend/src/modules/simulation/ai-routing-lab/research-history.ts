import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { repositoryRoot } from './lab-paths';

/**
 * Recorded research reports and artifacts are optional inputs: a distribution of
 * the system may ship without them. Each source therefore reports whether it is
 * available, not included in this distribution, or present but unreadable, so a
 * missing input is never confused with a load failure or an empty result.
 */
export type ResearchSourceStatus = 'AVAILABLE' | 'NOT_INCLUDED' | 'LOAD_FAILED';
export type ResearchHistoryStatus = ResearchSourceStatus | 'PARTIAL';
export interface ResearchPhase { source: string; title: string; content: string; sha256: string }

const errorCode = (error: unknown) => (error as NodeJS.ErrnoException)?.code ?? (error instanceof SyntaxError ? 'INVALID_JSON' : 'READ_ERROR');

function loadReports(root: string): { status: ResearchSourceStatus; phases: ResearchPhase[]; error?: string } {
  const directory = resolve(root, 'docs');
  if (!existsSync(directory)) return { status: 'NOT_INCLUDED', phases: [] };
  try {
    const phases: ResearchPhase[] = readdirSync(directory).filter(name => /^phase-ai-.*\.md$/.test(name)).sort().map(name => {
      const source = `docs/${name}`, content = readFileSync(resolve(root, source), 'utf8');
      return { source, title: content.split(/\r?\n/)[0].replace(/^# /, ''), content, sha256: createHash('sha256').update(content).digest('hex') };
    });
    return { status: phases.length ? 'AVAILABLE' : 'NOT_INCLUDED', phases };
  } catch (error) {
    return { status: 'LOAD_FAILED', phases: [], error: errorCode(error) };
  }
}

function loadArtifact(root: string, file: string) {
  const source = `research_rl/artifacts/${file}`, path = resolve(root, source);
  if (!existsSync(path)) return { source, status: 'NOT_INCLUDED' as ResearchSourceStatus, unavailable: true };
  try {
    const content = readFileSync(path, 'utf8');
    return { source, status: 'AVAILABLE' as ResearchSourceStatus, sha256: createHash('sha256').update(content).digest('hex'), data: JSON.parse(content) };
  } catch (error) {
    return { source, status: 'LOAD_FAILED' as ResearchSourceStatus, unavailable: true, error: errorCode(error) };
  }
}

function overallStatus(statuses: ResearchSourceStatus[]): ResearchHistoryStatus {
  if (statuses.includes('LOAD_FAILED')) return 'LOAD_FAILED';
  if (statuses.every(status => status === 'AVAILABLE')) return 'AVAILABLE';
  if (statuses.every(status => status === 'NOT_INCLUDED')) return 'NOT_INCLUDED';
  return 'PARTIAL';
}

const AVAILABILITY_MESSAGES: Record<ResearchHistoryStatus, string> = {
  AVAILABLE: 'Recorded research reports and artifacts are available.',
  NOT_INCLUDED: 'Recorded research reports and artifacts are not included in this distribution.',
  PARTIAL: 'Some recorded research reports or artifacts are not included in this distribution.',
  LOAD_FAILED: 'Some recorded research reports or artifacts are present but could not be loaded.',
};

export function researchHistory() {
  const root = repositoryRoot();
  const reports = loadReports(root);
  const sources = ['hospital-lookahead-v1/development-analysis.json', 'hospital-lookahead-v1/development-integrity.json', 'hospital-lookahead-v1/selection-decision.json', 'hospital-lookahead-v1/confirmation-results.json', 'hospital-lookahead-v1/confirmation-scenario-manifest.frozen.json', 'candidate-v2/training-summary.json', 'counterfactual-learning-v1/model-training-summary.json', 'candidate-value-v2/selection.json'];
  sources.push('hospital-lookahead-v1/development-scenario-manifest.json');
  const artifacts = sources.map(file => loadArtifact(root, file));
  const status = overallStatus([reports.status, ...artifacts.map(artifact => artifact.status)]);
  const availability = { status, message: AVAILABILITY_MESSAGES[status], reports: reports.status, ...(reports.error ? { reportsError: reports.error } : {}) };
  return { availability, phases: reports.phases, artifacts, diagnostics: ['Counterfactual replay', 'Candidate-value datasets', 'Short-horizon queue-area targets', 'Retrospective oracle: uses realized future information, never executable as a lab policy'], conclusion: 'None of the evaluated learning and planning approaches demonstrated sufficiently robust, practically significant superiority to justify replacing SYSTEM under the evaluated conditions. This does not establish global optimality or rule out other AI approaches.' };
}
