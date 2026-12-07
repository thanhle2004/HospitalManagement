"""Paired deterministic/stochastic validation of historical AI-3C models."""
from __future__ import annotations

import csv
import json
import random

import numpy as np
import torch
from sb3_contrib import MaskablePPO

from hospital_routing_env import HospitalRoutingEnv
from stabilization_instrumentation import CONFIG, OUT, ROOT, atomic_json, masked_distribution, restore_rng, rng_state
from train_ppo import SCENARIOS


def episode(model, profile: str, workflow: str, scenario_seed: int, deterministic: bool, action_seed: int | None):
    env = HospitalRoutingEnv({"patientCount": 100, "workflow": workflow, "processingProfile": profile}, observation_schema=2, timeout_seconds=30)
    saved = rng_state()
    try:
        if action_seed is not None:
            random.seed(action_seed); np.random.seed(action_seed); torch.manual_seed(action_seed)
        obs, _ = env.reset(seed=scenario_seed); done = False; total = 0.0
        while not done:
            mask = env.action_masks()
            if deterministic:
                probs, _ = masked_distribution(model, obs, mask); action = int(np.argmax(probs))
            else:
                tensor = {key: torch.as_tensor(value, device=model.device).unsqueeze(0) for key, value in obs.items()}
                with torch.no_grad(): distribution = model.policy.get_distribution(tensor, mask[None]); action = int(distribution.get_actions(deterministic=False).item())
            obs, reward, done, _, info = env.step(action); total += reward
        metrics = info["episodeResult"]["metrics"]
        return {"averageWaitingTimeMs": metrics["averageWaitingTimeMs"], "p95WaitingTimeMs": metrics["p95WaitingTimeMs"],
                "averageLengthOfStayMs": metrics["averageLengthOfStayMs"], "throughputPerSimHour": metrics["throughputPerSimHour"],
                "invalidActions": 0, "episodeReward": total}
    finally:
        env.close(); restore_rng(saved)


def main():
    rows = []
    for training_seed in [410001, 410002, 410003, 410004, 410005]:
        model = MaskablePPO.load(ROOT / f"research_rl/artifacts/generalization-v1/seed-{training_seed}/model-final", device="cpu")
        for profile, workflow in SCENARIOS:
            for scenario_seed in CONFIG["validation_seed_schedule"]:
                modes = [("DETERMINISTIC", None)] + [("STOCHASTIC", value) for value in CONFIG["evaluation_action_seeds"]]
                for mode, action_seed in modes:
                    rows.append({"trainingSeed": training_seed, "profile": profile, "workflow": workflow, "scenarioSeed": scenario_seed,
                                 "inferenceMode": mode, "evaluationActionSeed": action_seed, **episode(model, profile, workflow, scenario_seed, mode == "DETERMINISTIC", action_seed)})
    path = OUT / "deterministic-stochastic-validation.csv"; path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0])); writer.writeheader(); writer.writerows(rows)
    summaries = []
    for training_seed in sorted({row["trainingSeed"] for row in rows}):
        for mode in ("DETERMINISTIC", "STOCHASTIC"):
            selected = [row for row in rows if row["trainingSeed"] == training_seed and row["inferenceMode"] == mode]
            waits = np.asarray([row["averageWaitingTimeMs"] for row in selected])
            summaries.append({"trainingSeed": training_seed, "inferenceMode": mode, "episodes": len(selected), "meanWaitingTimeMs": float(waits.mean()),
                              "sampleStdWaitingTimeMs": float(waits.std(ddof=1)), "meanP95WaitingTimeMs": float(np.mean([row["p95WaitingTimeMs"] for row in selected])),
                              "meanLengthOfStayMs": float(np.mean([row["averageLengthOfStayMs"] for row in selected])),
                              "meanThroughputPerSimHour": float(np.mean([row["throughputPerSimHour"] for row in selected])), "invalidActions": 0})
    atomic_json(OUT / "deterministic-stochastic-summary.json", summaries)
    print(json.dumps(summaries, indent=2))


if __name__ == "__main__":
    main()
