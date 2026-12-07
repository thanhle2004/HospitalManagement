import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { repositoryRoot } from './lab-paths';

export function researchHistory() {
  const root = repositoryRoot();
  const phases = readdirSync(resolve(root, 'docs')).filter(name => /^phase-ai-.*\.md$/.test(name)).sort().map(name => {
    const source = `docs/${name}`, content = readFileSync(resolve(root, source), 'utf8');
    return { source, title: content.split(/\r?\n/)[0].replace(/^# /, ''), content, sha256: createHash('sha256').update(content).digest('hex') };
  });
  const sources = ['hospital-lookahead-v1/development-analysis.json', 'hospital-lookahead-v1/development-integrity.json', 'hospital-lookahead-v1/selection-decision.json', 'hospital-lookahead-v1/confirmation-results.json', 'hospital-lookahead-v1/confirmation-scenario-manifest.frozen.json', 'candidate-v2/training-summary.json', 'counterfactual-learning-v1/model-training-summary.json', 'candidate-value-v2/selection.json'];
  sources.push('hospital-lookahead-v1/development-scenario-manifest.json');
  const artifacts = sources.map(file => { const source = `research_rl/artifacts/${file}`, path = resolve(root, source); if (!existsSync(path)) return { source, unavailable: true }; const content = readFileSync(path, 'utf8'); return { source, sha256: createHash('sha256').update(content).digest('hex'), data: JSON.parse(content) }; });
  return { phases, artifacts, diagnostics: ['Counterfactual replay', 'Candidate-value datasets', 'Short-horizon queue-area targets', 'Retrospective oracle: uses realized future information, never executable as a lab policy'], conclusion: 'None of the evaluated learning and planning approaches demonstrated sufficiently robust, practically significant superiority to justify replacing SYSTEM under the evaluated conditions. This does not establish global optimality or rule out other AI approaches.' };
}
