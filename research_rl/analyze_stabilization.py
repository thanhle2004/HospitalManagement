"""Statistical analysis and report generation for Phase AI-3D.2."""
from __future__ import annotations

import csv
import itertools
import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np

from stabilization_instrumentation import CONFIG, OUT, ROOT, atomic_json


def read_csv(path: Path):
    with path.open(newline="") as stream: return list(csv.DictReader(stream))


def f(row, key): return float(row[key])


def summarize(values):
    a = np.asarray(values, dtype=float); n = len(a)
    sd = float(a.std(ddof=1)) if n > 1 else 0.0
    return {"n": n, "mean": float(a.mean()), "sampleStd": sd, "median": float(np.median(a)), "best": float(a.min()),
            "worst": float(a.max()), "ci95Low": float(a.mean() - (2.776 if n == 5 else 1.96) * sd / math.sqrt(n)),
            "ci95High": float(a.mean() + (2.776 if n == 5 else 1.96) * sd / math.sqrt(n))}


def js(p, q):
    p, q = np.asarray(p), np.asarray(q); m = (p + q) / 2
    def kl(a, b):
        nz = a > 0; return float(np.sum(a[nz] * np.log(a[nz] / b[nz])))
    return (kl(p, m) + kl(q, m)) / 2


def svg_lines(path, series, title, y_label):
    width, height, left, top, bottom = 900, 460, 80, 45, 60
    points = [value for values in series.values() for _, value in values]
    low, high = min(points), max(points)
    if math.isclose(low, high): high = low + 1
    x_values = sorted({x for values in series.values() for x, _ in values}); x0, x1 = min(x_values), max(x_values)
    colors = ["#2563eb", "#dc2626", "#16a34a", "#9333ea", "#ea580c"]
    body = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
            '<rect width="100%" height="100%" fill="white"/>', f'<text x="{width/2}" y="24" text-anchor="middle" font-family="sans-serif" font-size="18">{title}</text>',
            f'<line x1="{left}" y1="{top}" x2="{left}" y2="{height-bottom}" stroke="#333"/><line x1="{left}" y1="{height-bottom}" x2="{width-20}" y2="{height-bottom}" stroke="#333"/>',
            f'<text transform="translate(18 {height/2}) rotate(-90)" text-anchor="middle" font-family="sans-serif" font-size="12">{y_label}</text>']
    for index, (name, values) in enumerate(series.items()):
        coords = []
        for x, y in values:
            px = left + (x - x0) / max(1, x1 - x0) * (width-left-30); py = top + (high-y)/(high-low)*(height-top-bottom)
            coords.append(f"{px:.1f},{py:.1f}")
        color = colors[index % len(colors)]; body.append(f'<polyline fill="none" stroke="{color}" stroke-width="2" points="{" ".join(coords)}"/>')
        body.append(f'<text x="{width-190}" y="{55+index*18}" font-family="sans-serif" font-size="12" fill="{color}">{name}</text>')
    body.append(f'<text x="{width/2}" y="{height-15}" text-anchor="middle" font-family="sans-serif" font-size="12">training timesteps</text></svg>')
    path.write_text("\n".join(body))


def main():
    required = [OUT / "validation.csv", OUT / "checkpoint-probes.csv", OUT / "training-dynamics.csv", OUT / "stage-a/gate-results.json"]
    missing = [str(path) for path in required if not path.exists()]
    if missing: raise RuntimeError(f"Required artifacts missing: {missing}")
    validation, probes, dynamics = read_csv(required[0]), read_csv(required[1]), read_csv(required[2])
    seed_rows, group_summary, paired_rows = [], [], []
    for group in ("CONTROL", "S1_LOWER_LR"):
        for learner in [item["id"] for item in CONFIG["learnerSeedConfigurations"]]:
            for distribution in ("ID", "OOD"):
                selected = [r for r in validation if r["group"] == group and r["learnerSeed"] == learner and r["distribution"] == distribution and r["inferenceMode"] == "DETERMINISTIC"]
                seed_rows.append({"group": group, "learnerSeed": learner, "distribution": distribution,
                    "meanWaitingTimeMs": np.mean([f(r,"averageWaitingTimeMs") for r in selected]), "meanP95WaitingTimeMs": np.mean([f(r,"p95WaitingTimeMs") for r in selected]),
                    "meanMaxWaitingTimeMs": np.mean([f(r,"maxWaitingTimeMs") for r in selected]), "meanLengthOfStayMs": np.mean([f(r,"averageLengthOfStayMs") for r in selected]),
                    "meanThroughputPerSimHour": np.mean([f(r,"throughputPerSimHour") for r in selected]), "meanUtilizationPct": np.mean([f(r,"averageRoomUtilizationPct") for r in selected]),
                    "completedPatients": sum(f(r,"completedPatientCount") for r in selected), "invalidActions": sum(f(r,"invalidActions") for r in selected)})
        for distribution in ("ID", "OOD"):
            values = [r["meanWaitingTimeMs"] for r in seed_rows if r["group"] == group and r["distribution"] == distribution]
            group_summary.append({"group": group, "distribution": distribution, **summarize(values)})

    baseline_index = {(r["policy"], r["distribution"], r["conditionId"], r["scenarioSeed"]): r for r in validation if r["group"] == "BASELINE"}
    for row in validation:
        if row["group"] not in ("CONTROL", "S1_LOWER_LR") or row["inferenceMode"] != "DETERMINISTIC": continue
        for baseline in ("SYSTEM", "RANDOM_VALID"):
            other = baseline_index[(baseline, row["distribution"], row["conditionId"], row["scenarioSeed"])]
            paired_rows.append({"group": row["group"], "learnerSeed": row["learnerSeed"], "distribution": row["distribution"], "conditionId": row["conditionId"], "scenarioSeed": row["scenarioSeed"],
                                "baseline": baseline, "waitingDifferenceMs": f(row,"averageWaitingTimeMs") - f(other,"averageWaitingTimeMs")})

    final_step = max(int(r["timestep"]) for r in probes)
    action_summary = []
    for group in ("CONTROL", "S1_LOWER_LR"):
        for learner in [item["id"] for item in CONFIG["learnerSeedConfigurations"]]:
            selected = [r for r in probes if r["group"] == group and r["learnerSeed"] == learner and int(r["timestep"]) == final_step]
            action_summary.append({"group": group, "learnerSeed": learner, "states": len(selected),
                "minimumWaitSelectionRate": np.mean([r["minimumWaitSelected"] == "True" for r in selected]),
                "uniqueMinimumSelectionRate": np.mean([r["uniqueMinimumSelected"] == "True" for r in selected if r["minimumTie"] == "False"]),
                "systemAgreementRate": np.mean([r["systemAgreement"] == "True" for r in selected]),
                "meanEntropy": np.mean([f(r,"entropy") for r in selected]), "meanMargin": np.mean([f(r,"top1Top2Margin") for r in selected]),
                "meanProbabilityOnMinimumSet": np.mean([f(r,"probabilityOnMinimumSet") for r in selected])})

    divergence = []
    for group in ("CONTROL", "S1_LOWER_LR"):
        learners = [item["id"] for item in CONFIG["learnerSeedConfigurations"]]
        for timestep in sorted({int(r["timestep"]) for r in probes}):
            current = {(r["learnerSeed"], r["stateId"]): json.loads(r["probabilities"]) for r in probes if r["group"] == group and int(r["timestep"]) == timestep}
            pair_values = [js(current[(a,str(state))], current[(b,str(state))]) for a,b in itertools.combinations(learners,2) for state in range(60)]
            first_rows = {(r["learnerSeed"], r["stateId"]): json.loads(r["probabilities"]) for r in probes if r["group"] == group and int(r["timestep"]) == 512}
            from_first = [js(first_rows[(learner,str(state))], current[(learner,str(state))]) for learner in learners for state in range(60)]
            subset = [r for r in probes if r["group"] == group and int(r["timestep"]) == timestep]
            divergence.append({"group": group, "timestep": timestep, "meanPairwiseJensenShannon": np.mean(pair_values), "meanJensenShannonFromFirstCheckpoint": np.mean(from_first),
                               "minimumWaitSelectionRate": np.mean([r["minimumWaitSelected"] == "True" for r in subset]), "entropy": np.mean([f(r,"entropy") for r in subset]), "margin": np.mean([f(r,"top1Top2Margin") for r in subset])})

    control_id = next(r for r in group_summary if r["group"] == "CONTROL" and r["distribution"] == "ID")
    s1_id = next(r for r in group_summary if r["group"] == "S1_LOWER_LR" and r["distribution"] == "ID")
    control_ood = next(r for r in group_summary if r["group"] == "CONTROL" and r["distribution"] == "OOD")
    s1_ood = next(r for r in group_summary if r["group"] == "S1_LOWER_LR" and r["distribution"] == "OOD")
    robust = s1_id["mean"] < control_id["mean"] and s1_id["sampleStd"] <= control_id["sampleStd"] and s1_id["worst"] < control_id["worst"] and s1_ood["mean"] <= control_ood["mean"]
    degraded = s1_id["mean"] > control_id["mean"] and s1_id["worst"] > control_id["worst"] and s1_ood["mean"] > control_ood["mean"]
    treatment_verdict = "IMPROVED" if robust else "DEGRADED" if degraded else "NO CLEAR IMPROVEMENT"
    readiness = "CONDITIONAL PASS" if robust else "FAIL"

    # Separation is reported only at checkpoint resolution using final ID rank.
    control_seed = {r["learnerSeed"]: r["meanWaitingTimeMs"] for r in seed_rows if r["group"] == "CONTROL" and r["distribution"] == "ID"}
    ordered = sorted(control_seed, key=control_seed.get); good, poor = set(ordered[:2]), set(ordered[-2:])
    timing = []
    for timestep in sorted({int(r["timestep"]) for r in probes}):
        rates = {}
        for learner in ordered:
            subset = [r for r in probes if r["group"] == "CONTROL" and r["learnerSeed"] == learner and int(r["timestep"]) == timestep and r["minimumTie"] == "False"]
            rates[learner] = np.mean([r["uniqueMinimumSelected"] == "True" for r in subset])
        timing.append({"timestep": timestep, "goodMeanUniqueMinimum": np.mean([rates[x] for x in good]), "poorMeanUniqueMinimum": np.mean([rates[x] for x in poor]), "gap": np.mean([rates[x] for x in good])-np.mean([rates[x] for x in poor])})
    earliest = next((r["timestep"] for r in timing if abs(r["gap"]) >= .10), None)

    summaries = {"schemaVersion": 1, "treatmentVerdict": treatment_verdict, "readinessVerdict": readiness,
        "groupSummary": group_summary, "seedSummary": seed_rows, "actionSummary": action_summary,
        "pairedDifferences": [{"group": g, "distribution": d, "baseline": b,
                               "unit": "learner-seed mean of paired scenario differences",
                               **summarize([np.mean([r["waitingDifferenceMs"] for r in paired_rows if r["group"]==g and r["distribution"]==d and r["baseline"]==b and r["learnerSeed"]==learner]) for learner in [item["id"] for item in CONFIG["learnerSeedConfigurations"]]])}
                              for g in ("CONTROL","S1_LOWER_LR") for d in ("ID","OOD") for b in ("SYSTEM","RANDOM_VALID")],
        "divergenceTiming": {"goodControlSeeds": sorted(good), "poorControlSeeds": sorted(poor), "earliestObservedGapAtLeast10Points": earliest,
                             "resolution": "512 timesteps; this is observed separation, not exact causal divergence timing", "trajectory": timing},
        "executed": ["instrumented control (5x10240)", "S1 lower learning rate (5x10240)", "three short one-factor RNG perturbations (3x1024)"],
        "notExecuted": ["S2 entropy", "S3 extended budget", "S4 PPO update parameter"],
        "frozenSeedsUsed": False}
    atomic_json(OUT / "statistical-summary.json", summaries)
    for name, records in (("seed-summary.csv", seed_rows), ("paired-differences.csv", paired_rows), ("action-summary.csv", action_summary), ("divergence-summary.csv", divergence)):
        with (OUT/name).open("w", newline="") as stream:
            writer=csv.DictWriter(stream,fieldnames=list(records[0])); writer.writeheader(); writer.writerows(records)
    svg_lines(OUT/"minimum-wait-over-training.svg", {g:[(r["timestep"],r["minimumWaitSelectionRate"]) for r in divergence if r["group"]==g] for g in ("CONTROL","S1_LOWER_LR")}, "Minimum-wait selection over training", "selection rate")
    svg_lines(OUT/"policy-divergence-over-training.svg", {g:[(r["timestep"],r["meanPairwiseJensenShannon"]) for r in divergence if r["group"]==g] for g in ("CONTROL","S1_LOWER_LR")}, "Between-seed policy divergence", "mean Jensen-Shannon")
    svg_lines(OUT/"optimizer-dynamics.svg", {g:[(int(r["timestep"]),float(r["approxKl"])) for r in dynamics if r["group"]==g and r["learnerSeed"]=="L1"] for g in ("CONTROL","S1_LOWER_LR")}, "Approximate KL (representative L1)", "approx KL")
    print(json.dumps({"verdict": readiness, "treatmentVerdict": treatment_verdict, "controlID": control_id, "s1ID": s1_id, "controlOOD": control_ood, "s1OOD": s1_ood, "earliestObservedSeparation": earliest}, indent=2))


if __name__ == "__main__": main()
