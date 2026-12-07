# Pre-arrival workload research

Standalone, database-free paired experiment. No Nest module registration. Production selector and historical scenario generator are imported read-only; all simulation state is private to this module.

From repository root:

```powershell
node Backend/node_modules/jest/bin/jest.js --config Backend/jest.config.js --cacheDirectory .tmp-pa-jest --runInBand --testPathPattern='prearrival-research|benchmark|routing-engine|routing-strategy|check-in.service|doctor.service' --json --outputFile=docs/benchmark-results/prearrival-research-v1/test-results.json
node Backend/node_modules/jest/bin/jest.js --config Backend/jest.config.js --cacheDirectory .tmp-pa-jest --runInBand --testPathPattern='visits.service.spec|rooms.repository.spec|graph.util.spec' --json --outputFile=docs/benchmark-results/prearrival-research-v1/lifecycle-tests.json
```

From Backend (choose a new output directory for a fresh benchmark):

```powershell
node -r ts-node/register src/modules/simulation/prearrival-research/experiment.ts ../docs/benchmark-results/prearrival-research-v1
```

Independent replay and statistics use the Python standard library. Chart generation uses Matplotlib 3.11.2 (installed in the isolated `artifacts/prearrival-python` directory for this execution). Install it in your Python environment or that directory before generating the report. From root:

```powershell
python Backend/src/modules/simulation/prearrival-research/verify_report.py docs/benchmark-results/prearrival-research-v1
```

`protected-before.json` is an initial working-tree SHA-256 manifest. Tests compare protected files against it. To reproduce in another checkout, regenerate this manifest using equivalent protected relative paths (see audit.md); the archived run contains absolute original paths. The verifier also requires the matching Jest `test-results.json` and `lifecycle-tests.json`. Do not overwrite the published experiment; archive fresh output separately. API tests need local loopback access. On this Windows environment Jest's cache must use the writable workspace; the relative cache option above resolves under Backend/src.

`simulator.ts`: input materialization, pure observed-state routing adapter, explicit event simulator and metrics.
`experiment.ts`: fixed matrix, compressed complete inputs/traces, per-run results, paired statistics, validation.
`simulator.spec.ts`: targeted correctness tests plus source/artifact preservation.
`verify_report.py`: independent full event replay and paired-statistics recomputation, six-panel SVG and nine-section report.

All time units in events are milliseconds. Run metrics explicitly use seconds, percentages or rates. Full drain is mandatory; incomplete runs fail. Policy disagreement is available as same-state shadow selections and matched patient-step room differences across realized trajectories. See the report for limitations and interpretation.
