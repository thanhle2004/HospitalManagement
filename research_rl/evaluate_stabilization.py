"""Non-frozen ID/OOD evaluation for Phase AI-3D.2 control and S1."""
from __future__ import annotations

import csv
import json
import random

import numpy as np
import torch
from sb3_contrib import MaskablePPO

from hospital_routing_env import HospitalRoutingEnv
from stabilization_instrumentation import CONFIG, OUT, ROOT, masked_distribution, restore_rng, rng_state
from train_ppo import SCENARIOS

GENERALIZATION = json.loads((ROOT / "research_rl/generalization-config.v1.json").read_text())


def definitions():
    rows = [{"distribution": "ID", "conditionId": f"{p}_{w}", "patientCount": 100, "workflow": w, "processingProfile": p} for p, w in SCENARIOS]
    rows.extend({"distribution": "OOD", "conditionId": item["id"], **{k: v for k, v in item.items() if k != "id"}} for item in GENERALIZATION["oodScenarios"])
    return rows


def one_episode(env: HospitalRoutingEnv, policy: str, model, definition: dict, seed: int, mode: str, action_seed: int | None):
    config = {k: v for k, v in definition.items() if k not in ("distribution", "conditionId")}
    env.config = config
    saved = rng_state()
    try:
        if action_seed is not None:
            random.seed(action_seed); np.random.seed(action_seed); torch.manual_seed(action_seed)
        obs, _ = env.reset(seed=seed); done = False; total = 0.0
        while not done:
            if model is None:
                obs, reward, done, _, info = env.policy_step(policy)
            else:
                mask = env.action_masks()
                if mode == "DETERMINISTIC":
                    probabilities, _ = masked_distribution(model, obs, mask); action = int(np.argmax(probabilities))
                else:
                    tensor = {key: torch.as_tensor(value, device=model.device).unsqueeze(0) for key, value in obs.items()}
                    with torch.no_grad(): distribution = model.policy.get_distribution(tensor, mask[None]); action = int(distribution.get_actions(False).item())
                obs, reward, done, _, info = env.step(action)
            total += reward
        m = info["episodeResult"]["metrics"]
        return {"averageWaitingTimeMs": m["averageWaitingTimeMs"], "p95WaitingTimeMs": m["p95WaitingTimeMs"],
                "maxWaitingTimeMs": m["maxWaitingTimeMs"], "averageLengthOfStayMs": m["averageLengthOfStayMs"],
                "throughputPerSimHour": m["throughputPerSimHour"], "averageRoomUtilizationPct": m["averageRoomUtilizationPct"],
                "completedPatientCount": m["completedPatientCount"], "episodeReward": total, "invalidActions": 0}
    finally:
        restore_rng(saved)


def main():
    output = OUT / "validation.csv"
    rows = []
    for group in ("CONTROL", "S1_LOWER_LR"):
        for seed in CONFIG["learnerSeedConfigurations"]:
            model = MaskablePPO.load(OUT / f'training/{group}/{seed["id"]}/model-final.zip', device="cpu")
            env = HospitalRoutingEnv(observation_schema=2, timeout_seconds=30)
            try:
                for definition in definitions():
                    seeds = CONFIG["validation_seed_schedule"] if definition["distribution"] == "ID" else CONFIG["ood_validation_seed_schedule"]
                    for scenario_seed in seeds:
                        modes = [("DETERMINISTIC", None)]
                        if definition["distribution"] == "ID":
                            modes += [("STOCHASTIC", action_seed) for action_seed in CONFIG["evaluation_action_seeds"]]
                        for mode, action_seed in modes:
                            rows.append({"group": group, "learnerSeed": seed["id"], "policy": "CANDIDATE_PPO", **{k: definition[k] for k in ("distribution", "conditionId", "workflow", "processingProfile")},
                                         "scenarioSeed": scenario_seed, "inferenceMode": mode, "evaluationActionSeed": action_seed,
                                         **one_episode(env, "CANDIDATE_PPO", model, definition, scenario_seed, mode, action_seed)})
            finally:
                env.close()
            with output.with_suffix(".partial.json").open("w") as stream: json.dump(rows, stream)
    for policy in ("SYSTEM", "RANDOM_VALID"):
        env = HospitalRoutingEnv(observation_schema=1, timeout_seconds=30)
        try:
            for definition in definitions():
                seeds = CONFIG["validation_seed_schedule"] if definition["distribution"] == "ID" else CONFIG["ood_validation_seed_schedule"]
                for scenario_seed in seeds:
                    rows.append({"group": "BASELINE", "learnerSeed": None, "policy": policy, **{k: definition[k] for k in ("distribution", "conditionId", "workflow", "processingProfile")},
                                 "scenarioSeed": scenario_seed, "inferenceMode": "NATIVE", "evaluationActionSeed": None,
                                 **one_episode(env, policy, None, definition, scenario_seed, "NATIVE", None)})
        finally:
            env.close()
    with output.open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0])); writer.writeheader(); writer.writerows(rows)
    (OUT / "validation.json").write_text(json.dumps(rows, indent=2) + "\n")
    print(json.dumps({"rows": len(rows), "ppoModels": 10, "frozenSeedsUsed": False}, indent=2))


if __name__ == "__main__":
    main()
