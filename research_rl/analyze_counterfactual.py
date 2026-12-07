"""Artifact-only summaries for the bounded Phase AI-4B experiment."""
from __future__ import annotations

import csv
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "research_rl/artifacts/counterfactual-v1"


def main() -> None:
    with (OUT / "branch-level-results.csv").open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    groups: dict[str, list[dict[str, str]]] = defaultdict(list)
    for row in rows:
        groups[row["snapshotId"]].append(row)
    extrema = []
    for snapshot_id, values in groups.items():
        ordered = sorted(values, key=lambda row: float(row["deltaAverageWaitingTimeMs"]))
        for label, row in (("BEST_ORACLE", ordered[0]), ("WORST_ORACLE", ordered[-1])):
            extrema.append({"snapshotId": snapshot_id, "kind": label, "scenarioSeed": row["scenarioSeed"],
                            "workflow": row["workflow"], "processingProfile": row["processingProfile"],
                            "roomAllocation": row["roomAllocation"], "alternativeCandidate": row["alternativeCandidate"],
                            "deltaAverageWaitingTimeMs": row["deltaAverageWaitingTimeMs"],
                            "deltaP95WaitingTimeMs": row["deltaP95WaitingTimeMs"],
                            "deltaAverageLengthOfStayMs": row["deltaAverageLengthOfStayMs"]})
    with (OUT / "snapshot-oracle-bounds.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(extrema[0])); writer.writeheader(); writer.writerows(extrema)
    improved = [row for row in rows if row["outcomeClass"] == "IMPROVED"]
    degraded = [row for row in rows if row["outcomeClass"] == "DEGRADED"]
    summary = {
        "schemaVersion": 1, "comparisons": len(rows), "snapshots": len(groups),
        "improved": len(improved), "degraded": len(degraded), "tied": len(rows) - len(improved) - len(degraded),
        "improvedOutsideEstimatedWaitTies": sum(float(row["estimatedWaitingDeltaMs"]) != 0 for row in improved),
        "improvedDespiteGreaterEstimatedWait": sum(float(row["estimatedWaitingDeltaMs"]) > 0 for row in improved),
        "improvedMeanButWorseP95": sum(float(row["deltaP95WaitingTimeMs"]) > 0 for row in improved),
        "improvedMeanButWorseLOS": sum(float(row["deltaAverageLengthOfStayMs"]) > 0 for row in improved),
        "bestDeltaAverageWaitingTimeMs": min(float(row["deltaAverageWaitingTimeMs"]) for row in rows),
        "worstDeltaAverageWaitingTimeMs": max(float(row["deltaAverageWaitingTimeMs"]) for row in rows),
        "oracleWarning": "Best alternative per snapshot is a retrospective upper bound, not a deployable decision rule."
    }
    (OUT / "opportunity-summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    labels = ["Improved", "Degraded", "Tied"]; values = [summary["improved"], summary["degraded"], summary["tied"]]
    bars = "".join(f'<rect x="{120+i*160}" y="{330-v*7}" width="90" height="{v*7}" fill="{c}"/><text x="{165+i*160}" y="355" text-anchor="middle">{label}</text><text x="{165+i*160}" y="{320-v*7}" text-anchor="middle">{v}</text>' for i,(label,v,c) in enumerate(zip(labels,values,["#16856b","#c6534c","#718096"])))
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="100%" height="100%" fill="#fff"/><text x="320" y="35" text-anchor="middle" font-size="20">Counterfactual outcomes (n=63)</text>{bars}<line x1="80" y1="330" x2="570" y2="330" stroke="#222"/></svg>'
    (OUT / "counterfactual-outcomes.svg").write_text(svg, encoding="utf-8")
    ordered = sorted(float(row["deltaAverageWaitingTimeMs"])/1000 for row in rows)
    points = " ".join(f"{40+i*8.7:.1f},{200-value*3:.1f}" for i, value in enumerate(ordered))
    svg2 = f'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="100%" height="100%" fill="#fff"/><text x="320" y="30" text-anchor="middle" font-size="20">Mean-wait delta distribution</text><line x1="35" y1="200" x2="610" y2="200" stroke="#777" stroke-dasharray="4 4"/><polyline points="{points}" fill="none" stroke="#315f9e" stroke-width="3"/><text x="45" y="385">Alternative better ← delta seconds → SYSTEM better</text></svg>'
    (OUT / "mean-wait-delta-distribution.svg").write_text(svg2, encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
