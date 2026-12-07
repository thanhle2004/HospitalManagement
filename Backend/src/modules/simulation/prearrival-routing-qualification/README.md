# Isolated pre-arrival five-policy qualification

No production integration; no database, schema, API, Hybrid or AI changes. This directory is not registered in the application. Only qualification was authorized. Run caps count simulator invocations, including reference implementations and rejected inputs. The saved checkpoint prevents silently resetting counts after an assertion failure; a partial pilot cannot be restarted automatically.

From `Backend`, type-check this module and its imported dependencies:

```powershell
node node_modules/typescript/bin/tsc -p src/modules/simulation/prearrival-routing-qualification/tsconfig.json
```

Reconstruct and verify all 24 archived traces **without simulation**:

```powershell
node -r ts-node/register src/modules/simulation/prearrival-routing-qualification/verify-archive.ts
```

The commands actually used for initial qualification (recorded for reproduction, **not permission to spend another pilot budget**) were, from Backend:

```powershell
node -r ts-node/register src/modules/simulation/prearrival-routing-qualification/prepare.ts
node -r ts-node/register src/modules/simulation/prearrival-routing-qualification/qualify.ts
node -r ts-node/register src/modules/simulation/prearrival-routing-qualification/supplement.ts
```

Preparation requires `docs/benchmark-results/prearrival-routing-qualification/protected-before.json`, an initial SHA-256 working-content manifest with `files: [{path,sha256,bytes}]`, captured before any new code. The archived original manifest covers Backend/src, Backend/prisma, Backend/package.json, Backend/tsconfig.json, docs/benchmark-results and research_rl; excludes this new code/output directory, node_modules, .git, __pycache__, .venv-ai-lab, .pytest_cache and plot-cache. Fresh reproduction requires a separate authorized checkout with a newly captured baseline; original archival artifacts must never be deleted or overwritten to defeat guards. `prepare.ts` refuses existing reservations, `qualify.ts` refuses completed qualification, and `supplement.ts` refuses a second supplemental run. The archived failed floating-comparison attempt and its checkpoint are part of the historical execution record.

Seed roles, qualification cells/event order and caps are explicit JSON artifacts. `pilot-traces/*.json.gz` contains complete inputs and results; independent replay validates event order, durations, DAG, assignment, symbolic tokens, queue discipline, per-room integrals and all reported metrics. Timing is measured separately from deterministic results. `verify-archive.ts` cannot launch a simulation.

Exact benchmark semantics and revised hypothesis/safety proposals are in `docs/benchmark-results/prearrival-routing-qualification/`. No dev/holdout runner exists. A future authorized stage must implement a guarded orchestrator and analysis lock before efficacy, preserving these seeds/definitions. Do not call `simulate()` on reserved development/holdout inputs under qualification approval.
