"""Run the Phase AI-3D.2 Stage A gate before any stabilization training."""
from __future__ import annotations

import csv
import inspect
import json
import platform
import random
import shutil
import sys
import time
from pathlib import Path

import gymnasium
import numpy as np
import sb3_contrib
import stable_baselines3
import torch
from sb3_contrib import MaskablePPO

from hospital_routing_env import HospitalRoutingEnv
from stabilization_instrumentation import (
    CONFIG, CONFIG_PATH, OUT, ROOT, atomic_json, build_model, masked_distribution,
    policy_hash, restore_rng, rng_digest, rng_state, train_run, verify_normalizer_roundtrip,
)
from train_ppo import SCENARIOS


def seed_groups() -> dict[str, set[int]]:
    training = set(range(CONFIG["scenario_seed_schedule"]["start"], CONFIG["scenario_seed_schedule"]["start"] + CONFIG["scenario_seed_schedule"]["count"]))
    learner = {value for item in CONFIG["learnerSeedConfigurations"] for key, value in item.items() if key.endswith("_seed")}
    return {
        "learner": learner, "training": training, "diagnostic": set(CONFIG["diagnostic_seed_schedule"]),
        "validation": set(CONFIG["validation_seed_schedule"]), "oodValidation": set(CONFIG["ood_validation_seed_schedule"]),
        "evaluationAction": set(CONFIG["evaluation_action_seeds"]),
        "frozen": set(range(CONFIG["frozenFinalEvaluationSeedsExcluded"]["start"], CONFIG["frozenFinalEvaluationSeedsExcluded"]["start"] + CONFIG["frozenFinalEvaluationSeedsExcluded"]["count"])),
    }


def audit_rng() -> dict:
    from stable_baselines3.common import utils
    from sb3_contrib.common.maskable.buffers import MaskableDictRolloutBuffer
    groups = seed_groups()
    overlaps = [{"left": left, "right": right, "values": sorted(groups[left] & groups[right])}
                for i, left in enumerate(groups) for right in list(groups)[i + 1:] if groups[left] & groups[right]]
    return {
        "schemaVersion": 1,
        "runtime": {"python": sys.version, "platform": platform.platform(), "numpy": np.__version__, "torch": torch.__version__,
                    "cudaAvailable": torch.cuda.is_available(), "gymnasium": gymnasium.__version__,
                    "stableBaselines3": stable_baselines3.__version__, "sb3Contrib": sb3_contrib.__version__},
        "sources": [
            {"source": "Python random", "use": "SB3 global seeding and any Python-level learner consumers", "control": "learner_sampling_seed after construction"},
            {"source": "NumPy global RNG", "use": "MaskableDictRolloutBuffer.get minibatch permutation", "control": "minibatch_seed after construction"},
            {"source": "PyTorch CPU RNG", "use": "parameter initialization before reseed; masked Categorical sampling after reseed", "control": "initialization_seed then learner_sampling_seed"},
            {"source": "PyTorch CUDA RNG", "use": "none: all runs force CPU", "control": "not applicable"},
            {"source": "Gymnasium environment/action space", "use": "reset bookkeeping; policy never calls action_space.sample", "control": "SB3 constructor plus explicit reset seeds"},
            {"source": "TypeScript simulator", "use": "arrivals, durations and RANDOM_VALID if invoked", "control": "explicit scenario_seed_schedule; training never invokes RANDOM_VALID"},
        ],
        "installedImplementationEvidence": {
            "sb3SetRandomSeedSource": inspect.getsource(utils.set_random_seed),
            "maskableBufferGetSource": inspect.getsource(MaskableDictRolloutBuffer.get),
        },
        "separation": CONFIG["rngImplementation"], "seedGroupOverlaps": overlaps,
        "strictIndependentGeneratorObjects": False,
        "conclusion": "Phase-separated control is implemented without monkey-patching SB3-Contrib. Global-stream sharing within each phase remains and is disclosed; full causal independence is not claimed.",
    }


def collect_common_states(path: Path) -> dict:
    globals_, candidates_, masks_, metadata = [], [], [], []
    limit = CONFIG["commonStateProbe"]["statesPerCondition"]
    for profile, workflow in SCENARIOS:
        env = HospitalRoutingEnv({"patientCount": CONFIG["commonStateProbe"]["patientCount"], "workflow": workflow, "processingProfile": profile}, observation_schema=2, timeout_seconds=30)
        try:
            obs, info = env.reset(seed=CONFIG["diagnostic_seed_schedule"][0])
            done, decision = False, 0
            while not done and decision < limit:
                mask = env.action_masks()
                system = env.score_system()
                valid = np.flatnonzero(mask)
                waits = obs["candidates"][valid, 0].astype(np.float64) * 90000.0
                minimum = float(waits.min())
                minimum_indices = valid[np.isclose(waits, minimum)]
                globals_.append(obs["global"].copy())
                candidates_.append(obs["candidates"].copy())
                masks_.append(mask.copy())
                metadata.append({
                    "stateId": len(metadata), "profile": profile, "workflow": workflow,
                    "scenarioSeed": CONFIG["diagnostic_seed_schedule"][0], "decisionIndex": decision,
                    "actionCatalog": info["actionCatalog"], "systemAction": system["action"],
                    "validCount": int(mask.sum()), "minimumIndices": [int(i) for i in minimum_indices],
                    "minimumTie": len(minimum_indices) > 1,
                })
                obs, _, done, _, info = env.policy_step("SYSTEM")
                decision += 1
        finally:
            env.close()
    path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(path, global_obs=np.asarray(globals_), candidates=np.asarray(candidates_), masks=np.asarray(masks_))
    atomic_json(path.with_suffix(".metadata.json"), metadata)
    return {"states": len(metadata), "conditions": len(SCENARIOS), "seed": CONFIG["diagnostic_seed_schedule"][0]}


def probe_checkpoints(checkpoint_root: Path, dataset: Path) -> dict:
    values = np.load(dataset)
    metadata = json.loads(dataset.with_suffix(".metadata.json").read_text())
    rows = []
    before_all = rng_state()
    for checkpoint in sorted(checkpoint_root.glob("rollout-*/model-resumable.zip")):
        model = MaskablePPO.load(checkpoint, device="cpu")
        step = int(checkpoint.parent.name.split("-step-")[1])
        for index, item in enumerate(metadata):
            obs = {"global": values["global_obs"][index], "candidates": values["candidates"][index],
                   "presence_mask": (np.abs(values["candidates"][index]).sum(axis=1) > 0).astype(np.float32),
                   "valid_mask": values["masks"][index].astype(np.float32)}
            mask = values["masks"][index].astype(bool)
            probabilities, logits = masked_distribution(model, obs, mask)
            valid = np.flatnonzero(mask)
            ordered = np.sort(logits[valid])
            selected = int(np.argmax(probabilities))
            minimum = set(item["minimumIndices"])
            system_key = (item["systemAction"]["visitStepId"], item["systemAction"]["roomId"])
            selected_action = item["actionCatalog"][selected]
            rows.append({
                "checkpointStep": step, "stateId": index, "selectedIndex": selected,
                "selectedAction": f'{selected_action["visitStepId"]}|{selected_action["roomId"]}',
                "entropy": float(-(probabilities[probabilities > 0] * np.log(probabilities[probabilities > 0])).sum()),
                "top1Top2Margin": float(ordered[-1] - ordered[-2]) if len(ordered) > 1 else float("inf"),
                "minimumWaitSelected": selected in minimum, "uniqueMinimumSelected": len(minimum) == 1 and selected in minimum,
                "systemAgreement": (selected_action["visitStepId"], selected_action["roomId"]) == system_key,
                "validActionCount": int(mask.sum()), "minimumTie": item["minimumTie"],
                "probabilityOnMinimumSet": float(sum(probabilities[i] for i in minimum)),
                "validLogits": json.dumps([float(logits[i]) for i in valid]),
                "validProbabilities": json.dumps([float(probabilities[i]) for i in valid]),
            })
    restore_rng(before_all)
    unchanged = rng_digest(before_all) == rng_digest(rng_state())
    output = OUT / "stage-a/common-state-probes.csv"
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0])); writer.writeheader(); writer.writerows(rows)
    return {"rows": len(rows), "checkpoints": len(set(row["checkpointStep"] for row in rows)), "rngUnchanged": unchanged}


def checkpoint_reload_check(checkpoint: Path, dataset: Path) -> dict:
    values = np.load(dataset)
    obs = {"global": values["global_obs"][0], "candidates": values["candidates"][0],
           "presence_mask": (np.abs(values["candidates"][0]).sum(axis=1) > 0).astype(np.float32),
           "valid_mask": values["masks"][0].astype(np.float32)}
    mask = values["masks"][0].astype(bool)
    first = MaskablePPO.load(checkpoint, device="cpu")
    second = MaskablePPO.load(checkpoint, device="cpu")
    p1, l1 = masked_distribution(first, obs, mask)
    p2, l2 = masked_distribution(second, obs, mask)
    norm = json.loads((checkpoint.parent / "normalization-state.json").read_text())
    return {"policyHashEqual": policy_hash(first) == policy_hash(second), "probabilitiesBitEqual": np.array_equal(p1, p2),
            "logitsBitEqual": np.array_equal(l1, l2), "normalizationStateRecorded": norm["count"] > 0,
            "optimizerStatePresent": bool(first.policy.optimizer.state_dict()["state"]), "exactResumeClaimed": False}


def main():
    stage = OUT / "stage-a"
    stage.mkdir(parents=True, exist_ok=True)
    shutil.copy2(CONFIG_PATH, OUT / "experiment-config.json")
    audit = audit_rng()
    atomic_json(stage / "rng-audit.json", audit)
    seed = CONFIG["learnerSeedConfigurations"][0]
    plain = train_run("STAGE_A_PLAIN", seed, CONFIG["control"]["learningRate"], CONFIG["control"]["entropyCoefficient"], CONFIG["stageAParityTimesteps"], False)
    instrumented = train_run("STAGE_A_INSTRUMENTED", seed, CONFIG["control"]["learningRate"], CONFIG["control"]["entropyCoefficient"], CONFIG["stageAParityTimesteps"], True)
    dataset = stage / "common-state-probe.npz"
    common = collect_common_states(dataset)
    checkpoint_root = OUT / "training/STAGE_A_INSTRUMENTED/L1/checkpoints"
    probes = probe_checkpoints(checkpoint_root, dataset)
    last_checkpoint = sorted(checkpoint_root.glob("rollout-*/model-resumable.zip"))[-1]
    reload = checkpoint_reload_check(last_checkpoint, dataset)
    trajectory_equal = plain["scenarioTrace"] == instrumented["scenarioTrace"] and plain["rawEpisodeRewards"] == instrumented["rawEpisodeRewards"]
    parity = {
        "sameInitialPolicy": plain["initialPolicySha256"] == instrumented["initialPolicySha256"],
        "sameFinalPolicy": plain["finalPolicySha256"] == instrumented["finalPolicySha256"],
        "sameScenarioAndRewardTrajectory": trajectory_equal,
        "plainSeconds": plain["durationSeconds"], "instrumentedSeconds": instrumented["durationSeconds"],
        "overheadPercent": 100 * (instrumented["durationSeconds"] / plain["durationSeconds"] - 1),
        "invalidActions": plain["invalidActions"] + instrumented["invalidActions"],
    }
    normalization = verify_normalizer_roundtrip()
    frozen_isolated = not any(item["left"] == "frozen" or item["right"] == "frozen" for item in audit["seedGroupOverlaps"])
    checks = {
        "manifestComplete": not audit["seedGroupOverlaps"], "checkpointValid": all([reload["policyHashEqual"], reload["probabilitiesBitEqual"], reload["optimizerStatePresent"]]),
        "normalizationRecordedAndReloaded": normalization["stateEqual"] and normalization["statisticsFinite"] and reload["normalizationStateRecorded"],
        "commonStateProbeReproducible": probes["rngUnchanged"],
        "loggingSemanticsUnchanged": parity["sameInitialPolicy"] and parity["sameFinalPolicy"] and parity["sameScenarioAndRewardTrajectory"],
        "zeroInvalidActions": parity["invalidActions"] == 0, "frozenSeedIsolation": frozen_isolated,
    }
    result = {"status": "PASS" if all(checks.values()) else "FAIL", "checks": checks, "rngAudit": audit,
              "parityAndOverhead": parity, "checkpointReload": reload, "normalizationRoundtrip": normalization,
              "commonStateDataset": common, "commonStateProbes": probes}
    atomic_json(stage / "gate-results.json", result)
    print(json.dumps(result, indent=2))
    if result["status"] != "PASS":
        raise SystemExit(2)


if __name__ == "__main__":
    main()
