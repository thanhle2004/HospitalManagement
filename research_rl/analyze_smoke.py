"""Create Phase AI-3B validation summaries and a lightweight learning curve."""
from __future__ import annotations
import csv, json, statistics
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]; ART=ROOT/"research_rl/artifacts/smoke-v1"
rows=json.loads((ART/"validation.json").read_text()); metrics=["averageWaitingTimeMs","p95WaitingTimeMs","averageLengthOfStayMs","throughputPerSimHour","averageRoomUtilizationPct","completedPatientCount","episodeReward","invalidActions"]
table=[]; paired=[]
for profile in ["HOMOGENEOUS","HETEROGENEOUS"]:
  for workflow in ["INDEPENDENT","SEQUENTIAL","PARTIAL"]:
    group=[r for r in rows if r["profile"]==profile and r["workflow"]==workflow]
    record={"profile":profile,"workflow":workflow}
    for policy in ["PPO","RANDOM_VALID","SYSTEM"]:
      selected=[r for r in group if r["policy"]==policy]; record[policy]={m:statistics.mean(r[m] for r in selected) for m in metrics}
    table.append(record)
    for baseline in ["RANDOM_VALID","SYSTEM"]:
      paired.append({"profile":profile,"workflow":workflow,"baseline":baseline,**{m:statistics.mean(next(r[m] for r in group if r["policy"]=="PPO" and r["seed"]==seed)-next(r[m] for r in group if r["policy"]==baseline and r["seed"]==seed) for seed in sorted({r["seed"] for r in group})) for m in metrics}})
actions=Counter(a for r in rows if r["policy"]=="PPO" for a in r["actions"])
with (ART/"sb3-log/progress.csv").open() as f: progress=list(csv.DictReader(f))
points=[(int(float(r["time/total_timesteps"])),float(r["rollout/ep_rew_mean"])) for r in progress if r.get("rollout/ep_rew_mean")]
report={"validationSeedCount":3,"warning":"Smoke validation only; no significance or final-evaluation claim.","scenarioMeans":table,"pairedPpoMinusBaseline":paired,"ppoActionDistribution":dict(sorted(actions.items())),"learningCurve":{"first":points[0],"last":points[-1],"points":points}}
(ART/"validation-summary.json").write_text(json.dumps(report,indent=2)+"\n")
width,height=800,400; xs=[p[0] for p in points]; ys=[p[1] for p in points]; xmin,xmax=min(xs),max(xs); ymin,ymax=min(ys),max(ys); coords=" ".join(f"{50+(x-xmin)/(xmax-xmin)*720:.1f},{20+(ymax-y)/(ymax-ymin)*330:.1f}" for x,y in points)
svg=f'''<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}"><rect width="100%" height="100%" fill="white"/><text x="400" y="18" text-anchor="middle" font-family="sans-serif">Smoke training rollout mean reward</text><line x1="50" y1="350" x2="770" y2="350" stroke="black"/><line x1="50" y1="20" x2="50" y2="350" stroke="black"/><polyline points="{coords}" fill="none" stroke="#2563eb" stroke-width="2"/><text x="400" y="390" text-anchor="middle" font-family="sans-serif">timesteps</text></svg>'''
(ART/"learning-curve.svg").write_text(svg,encoding="utf-8"); print(json.dumps(report,indent=2))
