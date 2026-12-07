"""Evaluate all control/S1 rollout checkpoints on identical common states."""
from __future__ import annotations

import csv
import json
import math

import numpy as np
import torch
from sb3_contrib import MaskablePPO

from stabilization_instrumentation import CONFIG, OUT, masked_distribution, restore_rng, rng_digest, rng_state


def norm_delta(current, reference, prefixes):
    total = 0.0
    for name, value in current.items():
        if any(name.startswith(prefix) for prefix in prefixes):
            total += float(torch.sum((value.detach().cpu() - reference[name].detach().cpu()) ** 2))
    return math.sqrt(total)


def main():
    dataset = OUT / "stage-a/common-state-probe.npz"
    if not dataset.exists() or not dataset.with_suffix(".metadata.json").exists():
        raise RuntimeError("Required Stage A common-state dataset is missing")
    arrays = np.load(dataset); metadata = json.loads(dataset.with_suffix(".metadata.json").read_text())
    predictions, dynamics = [], []
    saved = rng_state()
    for group in ("CONTROL", "S1_LOWER_LR"):
        for seed in CONFIG["learnerSeedConfigurations"]:
            checkpoints = sorted((OUT / f'training/{group}/{seed["id"]}/checkpoints').glob("rollout-*/model-resumable.zip"))
            if len(checkpoints) != 20: raise RuntimeError(f"Expected 20 checkpoints for {group}/{seed['id']}, got {len(checkpoints)}")
            reference = MaskablePPO.load(checkpoints[0], device="cpu").policy.state_dict()
            summary = json.loads((OUT / f'training/{group}/{seed["id"]}/training-summary.json').read_text())
            for checkpoint_index, checkpoint in enumerate(checkpoints):
                model = MaskablePPO.load(checkpoint, device="cpu"); state = model.policy.state_dict()
                diagnostic = summary["optimizerDiagnostics"][checkpoint_index]
                ppo = diagnostic["ppoMetrics"]
                step = int(checkpoint.parent.name.split("-step-")[1])
                dynamics.append({"group": group, "learnerSeed": seed["id"], "timestep": step,
                    "actorChangeFromFirst": norm_delta(state, reference, ("candidate_scorer",)),
                    "criticChangeFromFirst": norm_delta(state, reference, ("value_net",)),
                    "sharedChangeFromFirst": norm_delta(state, reference, ("global_encoder", "candidate_encoder")),
                    "explainedVariance": ppo.get("train/explained_variance"), "valueLoss": ppo.get("train/value_loss"),
                    "approxKl": ppo.get("train/approx_kl"), "clipFraction": ppo.get("train/clip_fraction"),
                    "meanPreClipGradientNorm": diagnostic["preClipGradientNorm"]["mean"],
                    "gradientClipFrequency": diagnostic["gradientClipFrequency"]})
                candidate_batch = arrays["candidates"]
                mask_batch = arrays["masks"].astype(bool)
                obs_batch = {"global": arrays["global_obs"], "candidates": candidate_batch,
                             "presence_mask": (np.abs(candidate_batch).sum(axis=2) > 0).astype(np.float32),
                             "valid_mask": mask_batch.astype(np.float32)}
                tensor = {key: torch.as_tensor(value, device=model.device) for key, value in obs_batch.items()}
                with torch.no_grad():
                    distribution = model.policy.get_distribution(tensor, mask_batch)
                    logits_batch = model.policy.candidate_logits(tensor).detach().cpu().numpy()
                    probability_batch = distribution.distribution.probs.detach().cpu().numpy()
                for index, item in enumerate(metadata):
                    mask = mask_batch[index]; probs = probability_batch[index]; logits = logits_batch[index]
                    valid = np.flatnonzero(mask); selected = int(np.argmax(probs))
                    ordered = np.sort(logits[valid]); minimum = set(item["minimumIndices"]); selected_action = item["actionCatalog"][selected]
                    system = item["systemAction"]
                    predictions.append({"group": group, "learnerSeed": seed["id"], "timestep": step, "stateId": index,
                        "selectedIndex": selected, "minimumWaitSelected": selected in minimum,
                        "uniqueMinimumSelected": len(minimum) == 1 and selected in minimum,
                        "systemAgreement": selected_action["visitStepId"] == system["visitStepId"] and selected_action["roomId"] == system["roomId"],
                        "validActionCount": int(mask.sum()), "minimumTie": item["minimumTie"],
                        "entropy": float(-(probs[probs > 0] * np.log(probs[probs > 0])).sum()),
                        "top1Top2Margin": float(ordered[-1] - ordered[-2]) if len(ordered) > 1 else float("inf"),
                        "probabilityOnMinimumSet": float(sum(probs[i] for i in minimum)),
                        "probabilities": json.dumps([float(probs[i]) for i in valid])})
    restore_rng(saved)
    if rng_digest(saved) != rng_digest(rng_state()): raise RuntimeError("Offline probes changed caller RNG")
    for name, records in (("checkpoint-probes.csv", predictions), ("training-dynamics.csv", dynamics)):
        with (OUT / name).open("w", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=list(records[0])); writer.writeheader(); writer.writerows(records)
    print(json.dumps({"checkpointProbeRows": len(predictions), "dynamicsRows": len(dynamics), "rngUnchanged": True}, indent=2))


if __name__ == "__main__":
    main()
