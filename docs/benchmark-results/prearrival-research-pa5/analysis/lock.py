"""Run only after reviewing the complete verified exploratory findings."""
from common import *
from verify import integrity
assert read('exploratory/validation/events.json')['status']=='PASS'
assert read('exploratory/validation/statistics.json')['status']=='PASS'
assert not list((HERE/'confirmatory').rglob('*.json.gz')),'Holdout outcomes already exist'
assert not (HERE/'lock-manifest.json').exists(),'Do not overwrite an established holdout lock'
integrity()
stats=read('exploratory/results/aggregated-metrics.json')
counts={m:{name:sum(r.get('classification')==name for r in stats if r['metric']==m) for name in ('A','B','inconclusive')} for m in PRIMARY}
textfile('locked-analysis-plan.md','''# PA-5 locked confirmatory analysis plan

The verified exploratory matrix is complete: 1,440 runs, 720 pairs, 72 cells, 10 fresh paired seeds per cell. All original model and sample parity checks passed. The preregistered experiment remains valid; no factor, outcome, policy, statistical family or practical threshold is changed. All 72 cells remain in scope, regardless of exploratory results.

Execute exactly 4,320 holdout runs using the 30 reserved confirmatory seeds. All holdout input/outcome generation must start after this lock. No exploratory observations are pooled into confirmatory tests. For each of five primary metrics, apply Holm across 72 holdout cells. Ordinary paired 95% t intervals use n=30 and df=29; exploratory n=10 intervals use df=9. Relative and absolute practical sensitivity margins remain the preregistered illustrative values, with no equivalence claim. Four within-seed interval contrasts per base cell remain exploratory, with a separate 72-contrast Holm family per metric. Historical comparisons remain unpaired cross-cohort context.

Fixed sample size; no outcome-based exclusions or stopping. Resume only missing traces under unchanged hashes. Any fundamental defect or required method change stops execution and requires an explicit amendment; a false confirmatory label must not be retained. No new algorithm or production change is permitted.

This plan inherits every definition and gate in preregistration.md and experiment-config.json. Exploratory findings are summarized in exploratory/executive-summary.md; they guide interpretation only, not selection or tuning. The lock manifest binds the plan, configuration, seeds, simulation dependencies, independent verification and statistical analysis sources.
''')
execution=read('validation/execution-lock.json');paths={ROOT/r['path'] for r in execution['sources']}
paths.update(HERE/x for x in ('preregistration.md','locked-analysis-plan.md','experiment-config.json','seed-registry.json'))
paths.update(HERE/'analysis'/x for x in ('common.py','derive.py','analyze.py','verify.py'))
paths.update(P4/'analysis'/x for x in ('metrics.py','verify_events.py'))
paths.add(HERE.parent/'prearrival-research-pa2/analysis.py')
from datetime import datetime,timezone
save('lock-manifest.json',dict(status='LOCKED',lockedAtUtc=datetime.now(timezone.utc).isoformat(),holdoutInputsGeneratedAtLock=0,holdoutOutcomesGeneratedAtLock=0,exploratoryComplete=True,exploratoryPrimaryCounts=counts,changesToPreregisteredDesign=[],files=[dict(path=p.relative_to(ROOT).as_posix(),sha256=sha(p)) for p in sorted(paths)]))
print('Confirmatory plan LOCKED; holdout generation now permitted',flush=True)
