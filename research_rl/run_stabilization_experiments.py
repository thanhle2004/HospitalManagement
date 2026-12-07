"""Phase AI-3D.2 bounded Stage B training and short RNG ablations."""
from __future__ import annotations

import json
from copy import deepcopy

from stabilization_instrumentation import CONFIG, OUT, atomic_json, train_run


def main():
    gate = json.loads((OUT / "stage-a/gate-results.json").read_text())
    if gate["status"] != "PASS":
        raise RuntimeError("Stage A gate did not pass; Stage B is prohibited")
    completed = []
    control = CONFIG["control"]
    for seed in CONFIG["learnerSeedConfigurations"]:
        completed.append(train_run("CONTROL", seed, control["learningRate"], control["entropyCoefficient"], CONFIG["trainingTimesteps"], True))
    s1 = CONFIG["treatments"]["S1_LOWER_LR"]
    for seed in CONFIG["learnerSeedConfigurations"]:
        completed.append(train_run("S1_LOWER_LR", seed, s1["learningRate"], control["entropyCoefficient"], CONFIG["trainingTimesteps"], True))

    # One-at-a-time, short paired perturbations around L1. These test observable
    # sensitivity, not full causal isolation of global library RNG streams.
    reference = CONFIG["learnerSeedConfigurations"][0]
    ablations = []
    for name, field, value in [
        ("INIT_ONLY", "initialization_seed", 510002),
        ("SAMPLING_ONLY", "learner_sampling_seed", 520002),
        ("MINIBATCH_ONLY", "minibatch_seed", 530002),
    ]:
        spec = deepcopy(reference); spec["id"] = name; spec[field] = value
        ablations.append(train_run("RNG_ABLATION", spec, control["learningRate"], control["entropyCoefficient"], CONFIG["stageAParityTimesteps"], True))
    baseline = json.loads((OUT / "training/STAGE_A_INSTRUMENTED/L1/training-summary.json").read_text())
    comparison = [{
        "name": row["seedConfiguration"]["id"], "changedField": next(key for key in ("initialization_seed", "learner_sampling_seed", "minibatch_seed") if row["seedConfiguration"][key] != reference[key]),
        "initialHashChanged": row["initialPolicySha256"] != baseline["initialPolicySha256"],
        "finalHashChanged": row["finalPolicySha256"] != baseline["finalPolicySha256"],
        "rewardTrajectoryChanged": row["rawEpisodeRewards"] != baseline["rawEpisodeRewards"],
    } for row in ablations]
    atomic_json(OUT / "rng-ablation-results.json", {"baseline": "STAGE_A_INSTRUMENTED/L1", "runs": comparison,
        "interpretationLimit": "One-factor phase-separated global-seed perturbations; not independent Generator injection and not a factorial causal estimate."})
    atomic_json(OUT / "training-runs.json", completed)
    print(json.dumps({"fullRuns": len(completed), "rngAblations": comparison}, indent=2))


if __name__ == "__main__":
    main()
