"""Artifact-only candidate-score diagnostics for Phase AI-4A."""
from __future__ import annotations

import csv
import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np
import torch
from sb3_contrib import MaskablePPO

from stabilization_instrumentation import ROOT, masked_distribution, restore_rng, rng_digest, rng_state

CONFIG = json.loads((ROOT / "research_rl/routing-opportunity-config.v1.json").read_text())
OUT = ROOT / CONFIG["artifactDirectory"]


def rank_average(values: np.ndarray, descending: bool = False) -> np.ndarray:
    values = -values if descending else values
    order = np.argsort(values, kind="stable")
    ranks = np.empty(len(values), dtype=float)
    cursor = 0
    while cursor < len(values):
        end = cursor + 1
        while end < len(values) and values[order[end]] == values[order[cursor]]: end += 1
        ranks[order[cursor:end]] = (cursor + end - 1) / 2 + 1
        cursor = end
    return ranks


def spearman(x, y):
    if len(x) < 2: return None
    rx, ry = rank_average(np.asarray(x)), rank_average(np.asarray(y))
    if np.std(rx) == 0 or np.std(ry) == 0: return None
    return float(np.corrcoef(rx, ry)[0, 1])


def add_rows(rows, source, model, stratum, state_id, profile, workflow, waits, logits, probs, valid_indices, minimum_indices, system_action, catalog):
    wait_rank = rank_average(np.asarray(waits))
    score_rank = rank_average(np.asarray(logits), descending=True)
    selected = int(valid_indices[int(np.argmax(probs))])
    system_key = (system_action["visitStepId"], system_action["roomId"])
    margin = float(np.sort(logits)[-1] - np.sort(logits)[-2]) if len(logits) > 1 else math.inf
    rho = spearman(logits, [-value for value in waits])
    for offset, candidate_index in enumerate(valid_indices):
        action = catalog[int(candidate_index)]
        rows.append({"source": source, "model": model, "stratum": stratum, "stateId": state_id, "profile": profile, "workflow": workflow,
            "validCandidateCount": len(valid_indices), "candidateIndex": int(candidate_index), "visitStepId": action["visitStepId"], "roomId": action["roomId"],
            "estimatedWaitingSeconds": float(waits[offset]), "actorLogit": float(logits[offset]), "maskedProbability": float(probs[offset]),
            "waitRank": float(wait_rank[offset]), "actorScoreRank": float(score_rank[offset]),
            "systemSelected": (action["visitStepId"], action["roomId"]) == system_key, "minimumWaitTie": int(candidate_index) in minimum_indices,
            "deterministicSelected": int(candidate_index) == selected, "stateSpearmanScoreVsNegativeWait": rho, "stateTopMargin": margin})


def historical(rows):
    states = json.loads((ROOT / CONFIG["historicalCommonStateArtifact"]).read_text())
    selected = {str(value): label for label, values in CONFIG["historicalModels"].items() for value in values}
    for state in states:
        valid = state["validIndices"]
        waits = [next(c["estimatedWaitSeconds"] for c in state["candidates"] if c["index"] == index) for index in valid]
        minimum = {c["index"] for c in state["candidates"] if c["isMinimum"]}
        catalog = [None] * (max(valid) + 1)
        for c in state["candidates"]: catalog[c["index"]] = c["action"]
        for model, stratum in selected.items():
            prediction = state["predictions"][model]
            add_rows(rows, "AI3D1_7200", model, stratum, state["stateId"], state["profile"], state["workflow"], waits,
                     prediction["logits"], prediction["probabilities"], valid, minimum, state["systemAction"], catalog)


def stabilization(rows):
    path = ROOT / CONFIG["stabilizationCommonStateArtifact"]
    arrays = np.load(path); metadata = json.loads(path.with_suffix(".metadata.json").read_text())
    saved = rng_state()
    try:
        for label, learners in CONFIG["stabilizationModels"].items():
            group = "CONTROL" if label.startswith("CONTROL") else "S1_LOWER_LR"
            stratum = "GOOD" if label.endswith("GOOD") else "POOR"
            for learner in learners:
                model = MaskablePPO.load(ROOT / f"research_rl/artifacts/stabilization-v1/training/{group}/{learner}/model-final.zip", device="cpu")
                for index, item in enumerate(metadata):
                    candidates = arrays["candidates"][index]; mask = arrays["masks"][index].astype(bool); valid = np.flatnonzero(mask)
                    obs = {"global": arrays["global_obs"][index], "candidates": candidates,
                           "presence_mask": (np.abs(candidates).sum(axis=1) > 0).astype(np.float32), "valid_mask": mask.astype(np.float32)}
                    probs_full, logits_full = masked_distribution(model, obs, mask)
                    add_rows(rows, f"AI3D2_{group}", learner, stratum, item["stateId"], item["profile"], item["workflow"],
                             candidates[valid, 0] * 90000, logits_full[valid], probs_full[valid], valid, set(item["minimumIndices"]), item["systemAction"], item["actionCatalog"])
    finally:
        restore_rng(saved)
    if rng_digest(saved) != rng_digest(rng_state()): raise RuntimeError("Diagnostic inference changed RNG state")


def aggregate(rows, keys):
    groups = defaultdict(list)
    for row in rows: groups[tuple(row[key] for key in keys)].append(row)
    result = []
    for values, group in groups.items():
        state_groups = defaultdict(list)
        for row in group: state_groups[row["stateId"]].append(row)
        state_summaries = []
        for candidates in state_groups.values():
            selected = next(row for row in candidates if row["deterministicSelected"])
            minima = [row for row in candidates if row["minimumWaitTie"]]
            state_summaries.append({"rho": candidates[0]["stateSpearmanScoreVsNegativeWait"], "selectedMinimum": selected["minimumWaitTie"],
                                    "uniqueMinimumSelected": len(minima) == 1 and selected["minimumWaitTie"], "unique": len(minima) == 1,
                                    "minimumMass": sum(row["maskedProbability"] for row in minima), "margin": candidates[0]["stateTopMargin"], "count": len(candidates)})
        valid_rhos = [item["rho"] for item in state_summaries if item["rho"] is not None]
        result.append({**dict(zip(keys, values)), "states": len(state_summaries), "candidateRows": len(group),
            "meanSpearmanScoreVsNegativeWait": float(np.mean(valid_rhos)) if valid_rhos else None,
            "minimumWaitSelectionRate": float(np.mean([x["selectedMinimum"] for x in state_summaries])),
            "uniqueMinimumStates": sum(x["unique"] for x in state_summaries),
            "uniqueMinimumSelectionRate": float(np.mean([x["uniqueMinimumSelected"] for x in state_summaries if x["unique"]])) if any(x["unique"] for x in state_summaries) else None,
            "meanProbabilityMassOnMinimum": float(np.mean([x["minimumMass"] for x in state_summaries])),
            "meanTopMargin": float(np.mean([x["margin"] for x in state_summaries if math.isfinite(x["margin"])])),
            "meanCandidateCount": float(np.mean([x["count"] for x in state_summaries]))})
    return result


def write_csv(path, records):
    with path.open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(records[0])); writer.writeheader(); writer.writerows(records)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []; historical(rows); stabilization(rows)
    for row in rows:
        count = row["validCandidateCount"]
        row["candidateCountBand"] = "2" if count <= 2 else "3-4" if count <= 4 else "5+"
    overall = aggregate(rows, ["source", "model", "stratum"])
    by_workflow = aggregate(rows, ["source", "model", "stratum", "workflow"])
    by_profile = aggregate(rows, ["source", "model", "stratum", "profile"])
    by_count = aggregate(rows, ["source", "model", "stratum", "candidateCountBand"])
    write_csv(OUT / "candidate-scores.csv", rows)
    write_csv(OUT / "candidate-score-summary.csv", overall)
    write_csv(OUT / "candidate-score-by-workflow.csv", by_workflow)
    write_csv(OUT / "candidate-score-by-profile.csv", by_profile)
    write_csv(OUT / "candidate-score-by-candidate-count.csv", by_count)
    extreme = [r for r in overall if r["source"] == "AI3D2_CONTROL" and r["model"] == "L4"][0]
    result = {"schemaVersion": 1, "candidateRows": len(rows), "overall": overall,
              "extremeZeroPercentReproduction": {"model": "CONTROL/L4", "reportedRate": 0.0,
                  "recomputedRate": extreme["uniqueMinimumSelectionRate"], "uniqueMinimumStates": extreme["uniqueMinimumStates"],
                  "status": "PASS" if extreme["uniqueMinimumSelectionRate"] == 0 else "FAIL"},
              "rngUnchanged": True, "trainingExecuted": False, "frozenSeedsUsed": False,
              "interpretation": "Fixed-observation score/wait associations are observational and do not establish counterfactual action effects."}
    (OUT / "candidate-score-diagnostics.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({"candidateRows": len(rows), "summaries": len(overall), "extreme": result["extremeZeroPercentReproduction"]}, indent=2))


if __name__ == "__main__": main()
