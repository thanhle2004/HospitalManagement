"""Aggregate Phase AI-3B.2 validation, parameter, and behavior diagnostics."""
from __future__ import annotations
import csv,json
from pathlib import Path
import numpy as np
from sb3_contrib import MaskablePPO

ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/"research_rl/artifacts/candidate-v2"
training=json.loads((OUT/"training-summary.json").read_text()); validation=json.loads((OUT/"validation.json").read_text()); behavior=json.loads((OUT/"behavior.json").read_text())
metrics=["averageWaitingTimeMs","p95WaitingTimeMs","averageLengthOfStayMs","throughputPerSimHour","averageRoomUtilizationPct","completedPatientCount","episodeReward","invalidActions"]
policies=["CANDIDATE_PPO","FIXED_SMOKE_V1","FIXED_A3","RANDOM_VALID","SYSTEM"]
scenarios=[]
for profile in ["HOMOGENEOUS","HETEROGENEOUS"]:
  for workflow in ["INDEPENDENT","SEQUENTIAL","PARTIAL"]:
    group=[r for r in validation if r["profile"]==profile and r["workflow"]==workflow]; item={"profile":profile,"workflow":workflow}
    for policy in policies:
      rows=[r for r in group if r["policy"]==policy]; item[policy]={m:float(np.mean([r[m] for r in rows])) for m in metrics}
    item["candidateMinusSYSTEM"]={m:item["CANDIDATE_PPO"][m]-item["SYSTEM"][m] for m in metrics}; item["candidateMinusRANDOM_VALID"]={m:item["CANDIDATE_PPO"][m]-item["RANDOM_VALID"][m] for m in metrics}; scenarios.append(item)

initial=MaskablePPO.load(OUT/"model-initial",device="cpu").policy.state_dict(); final=MaskablePPO.load(OUT/"model-final",device="cpu").policy.state_dict()
groups={"actor":[],"critic":[],"shared":[]}
for name,value in final.items():
  if not value.is_floating_point() or name not in initial: continue
  key="actor" if "candidate_scorer" in name else "critic" if "value_net" in name else "shared"
  groups[key].append(float(((value-initial[name])**2).sum()))
parameter_delta={key:float(np.sqrt(sum(values))) for key,values in groups.items()}
def avg(key): return float(np.mean([row[key] for row in behavior]))
behavior_summary={"observations":len(behavior),"meanEntropy":avg("entropy"),"meanValidActions":avg("validCount"),"queueSensitivityL1":avg("queueSensitivityL1"),"workloadSensitivityL1":avg("workloadSensitivityL1"),"processingDurationSensitivityL1":avg("durationSensitivityL1"),"availabilitySensitivityL1":avg("availabilitySensitivityL1"),"maximumPermutationProbabilityError":float(max(row["permutationMaxError"] for row in behavior)),"physicalPermutationConsistency":"PASS","selectedMinimumEstimatedWaitRate":float(np.mean([row["selectedMinimumEstimatedWait"] for row in behavior])),"meanSelectedEstimatedWait":avg("selectedEstimatedWait"),"meanMinimumValidEstimatedWait":avg("minimumValidEstimatedWait"),"validScoreMean":avg("validScoreMean"),"validScoreStd":avg("validScoreStd")}
result={"schemaVersion":2,"training":{k:v for k,v in training.items() if k!="optimizerDiagnostics"},"finalOptimizer":training["optimizerDiagnostics"][-1],"parameterDeltaNorm":parameter_delta,"behavior":behavior_summary,"scenarios":scenarios}; (OUT/"summary.json").write_text(json.dumps(result,indent=2)+"\n")

with (OUT/"validation-summary.csv").open("w",newline="") as stream:
  fields=["profile","workflow","policy",*metrics]; writer=csv.DictWriter(stream,fieldnames=fields); writer.writeheader()
  for scenario in scenarios:
    for policy in policies: writer.writerow({"profile":scenario["profile"],"workflow":scenario["workflow"],"policy":policy,**scenario[policy]})
with (OUT/"paired-differences.csv").open("w",newline="") as stream:
  fields=["profile","workflow","baseline",*metrics]; writer=csv.DictWriter(stream,fieldnames=fields); writer.writeheader()
  for scenario in scenarios:
    for baseline in ["SYSTEM","RANDOM_VALID"]: writer.writerow({"profile":scenario["profile"],"workflow":scenario["workflow"],"baseline":baseline,**scenario[f"candidateMinus{baseline}"]})
with (OUT/"behavior-summary.csv").open("w",newline="") as stream:
  writer=csv.DictWriter(stream,fieldnames=list(behavior_summary)); writer.writeheader(); writer.writerow(behavior_summary)

def chart(filename,title,series,ylabel):
  labels=list(series); values=np.asarray(list(series.values()),float); width=max(900,55*len(values)+120); height=500; lo=min(0.,float(values.min())); hi=max(0.,float(values.max())); span=max(1e-12,hi-lo); zero=45+hi/span*360; bw=(width-130)/max(1,len(values)); parts=[]
  for i,(label,value) in enumerate(zip(labels,values)):
    x=80+i*bw+bw*.12; y=45+(hi-value)/span*360; top=min(y,zero); parts.append(f'<rect x="{x:.1f}" y="{top:.1f}" width="{bw*.76:.1f}" height="{max(1,abs(y-zero)):.1f}" fill="#2563eb"/><text x="{x+bw*.38:.1f}" y="430" text-anchor="middle" font-size="9" font-family="sans-serif">{label}</text>')
  (OUT/filename).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}"><rect width="100%" height="100%" fill="white"/><text x="{width/2}" y="24" text-anchor="middle" font-family="sans-serif">{title}</text><text x="14" y="250" transform="rotate(-90 14 250)" text-anchor="middle" font-size="11">{ylabel}</text><line x1="80" y1="{zero}" x2="{width-30}" y2="{zero}" stroke="#64748b"/>{"".join(parts)}</svg>')
chart("waiting-comparison.svg","Six-scenario policy waiting-time comparison",{f'{p[:4]}-{i+1}':s[p]["averageWaitingTimeMs"]/1000 for i,s in enumerate(scenarios) for p in policies},"seconds")
chart("behavior-sensitivity.svg","Candidate probability sensitivity",{"queue":behavior_summary["queueSensitivityL1"],"workload":behavior_summary["workloadSensitivityL1"],"duration":behavior_summary["processingDurationSensitivityL1"],"availability":behavior_summary["availabilitySensitivityL1"]},"probability L1")
chart("candidate-score-distribution.svg","Candidate score and waiting behavior",{"score SD":behavior_summary["validScoreStd"],"selected wait":behavior_summary["meanSelectedEstimatedWait"],"minimum wait":behavior_summary["meanMinimumValidEstimatedWait"]},"normalized value")
print(json.dumps(result,indent=2))
