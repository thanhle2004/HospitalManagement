"""Statistical summaries, selection, and plots for Phase AI-3C."""
from __future__ import annotations
import csv,json,shutil
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/"research_rl/artifacts/generalization-v1"
config=json.loads((OUT/"experiment-manifest.json").read_text()); training=json.loads((OUT/"training.json").read_text()); rows=json.loads((OUT/"validation.json").read_text()); behavior=json.loads((OUT/"behavior.json").read_text())
metrics=["averageWaitingTimeMs","p95WaitingTimeMs","maxWaitingTimeMs","averageLengthOfStayMs","throughputPerSimHour","averageRoomUtilizationPct","completedPatientCount","episodeReward","invalidActions"]
seeds=config["modelInitializationSeeds"]

def mean(values): return float(np.mean(list(values)))
def sd(values): return float(np.std(values,ddof=1)) if len(values)>1 else 0.
def ci(values):
  values=list(values); critical=2.776 if len(values)==5 else 4.303 if len(values)==3 else 1.96
  half=critical*sd(values)/np.sqrt(len(values)) if len(values)>1 else 0.; return [mean(values)-half,mean(values)+half]
def match(**criteria): return [r for r in rows if all(r[k]==v for k,v in criteria.items())]

model_summary=[]
for seed in seeds:
  id_rows=match(policy="CANDIDATE_PPO",trainingSeed=seed,distribution="ID"); ood_rows=match(policy="CANDIDATE_PPO",trainingSeed=seed,distribution="OOD")
  model_summary.append({"trainingSeed":seed,"idMeanWaitingMs":mean(r["averageWaitingTimeMs"] for r in id_rows),"idWorstConditionMeanWaitingMs":max(mean(r["averageWaitingTimeMs"] for r in id_rows if r["conditionId"]==condition) for condition in sorted({r["conditionId"] for r in id_rows})),"oodMeanWaitingMs":mean(r["averageWaitingTimeMs"] for r in ood_rows),"invalidActions":sum(r["invalidActions"] for r in id_rows+ood_rows),"completed":all(r["completedPatientCount"]==({x["id"]:x["patientCount"] for x in config["oodScenarios"]}.get(r["conditionId"],100)) for r in id_rows+ood_rows)})
eligible=[r for r in model_summary if r["invalidActions"]==0 and r["completed"]]; selected=min(eligible,key=lambda r:(r["idMeanWaitingMs"],r["idWorstConditionMeanWaitingMs"],r["trainingSeed"]))

condition_summary=[]
for distribution in ["ID","OOD"]:
 for condition in sorted({r["conditionId"] for r in rows if r["distribution"]==distribution}):
  system=match(policy="SYSTEM",distribution=distribution,conditionId=condition); random=match(policy="RANDOM_VALID",distribution=distribution,conditionId=condition)
  system_by={r["scenarioSeed"]:r for r in system}; random_by={r["scenarioSeed"]:r for r in random}; per_model=[]; system_diffs=[]; random_diffs=[]
  for seed in seeds:
   candidates=match(policy="CANDIDATE_PPO",trainingSeed=seed,distribution=distribution,conditionId=condition); per_model.append(mean(r["averageWaitingTimeMs"] for r in candidates)); system_diffs.append(mean(r["averageWaitingTimeMs"]-system_by[r["scenarioSeed"]]["averageWaitingTimeMs"] for r in candidates)); random_diffs.append(mean(r["averageWaitingTimeMs"]-random_by[r["scenarioSeed"]]["averageWaitingTimeMs"] for r in candidates))
  condition_summary.append({"distribution":distribution,"conditionId":condition,"candidateMeanWaitingMs":mean(per_model),"trainingSeedSdMs":sd(per_model),"trainingSeed95CiMs":ci(per_model),"systemMeanWaitingMs":mean(r["averageWaitingTimeMs"] for r in system),"randomMeanWaitingMs":mean(r["averageWaitingTimeMs"] for r in random),"candidateMinusSystemMeanMs":mean(system_diffs),"candidateMinusSystemTrainingSeedSdMs":sd(system_diffs),"candidateMinusSystem95CiMs":ci(system_diffs),"candidateMinusRandomMeanMs":mean(random_diffs),"candidateMinusRandom95CiMs":ci(random_diffs)})

scenario_seed_summary=[]
for distribution in ["ID","OOD"]:
 for condition in sorted({r["conditionId"] for r in rows if r["distribution"]==distribution}):
  candidate=match(policy="CANDIDATE_PPO",distribution=distribution,conditionId=condition); scenario_values=[]
  for scenario_seed in sorted({r["scenarioSeed"] for r in candidate}): scenario_values.append(mean(r["averageWaitingTimeMs"] for r in candidate if r["scenarioSeed"]==scenario_seed))
  scenario_seed_summary.append({"distribution":distribution,"conditionId":condition,"scenarioSeedMeanMs":mean(scenario_values),"scenarioSeedSdMs":sd(scenario_values),"scenarioSeed95CiMs":ci(scenario_values),"scenarioSeedCount":len(scenario_values)})

behavior_summary=[]
for seed in seeds+[31000001]:
 policy="CANDIDATE_PPO" if seed in seeds else "CANDIDATE_B3B2"
 for distribution in ["ID","OOD"]:
  values=[r for r in behavior if r["policy"]==policy and r["trainingSeed"]==seed and r["distribution"]==distribution]
  behavior_summary.append({"policy":policy,"trainingSeed":seed,"distribution":distribution,"observations":len(values),"physicalAgreementRate":mean(r["physicalAgreement"] for r in values),"minimumWaitSelectionRate":mean(r["selectedMinimumWait"] for r in values),"higherWaitRate":mean(r["higherWaitThanSystem"] for r in values),"meanDisagreementGapSeconds":mean(r["estimatedWaitGapSeconds"] for r in values if r["estimatedWaitGapSeconds"]>0) if any(r["estimatedWaitGapSeconds"]>0 for r in values) else 0.,"queueSensitivityL1":mean(r["queueSensitivityL1"] for r in values),"workloadSensitivityL1":mean(r["workloadSensitivityL1"] for r in values),"processingDurationSensitivityL1":mean(r["processingDurationSensitivityL1"] for r in values),"availabilitySensitivityL1":mean(r["availabilitySensitivityL1"] for r in values),"meanEntropy":mean(r["entropy"] for r in values),"meanScoreStd":mean(r["scoreStd"] for r in values),"maxPermutationError":max(r["permutationMaxError"] for r in values),"candidateCounts":sorted(set(r["candidateCount"] for r in values)),"validCounts":sorted(set(r["validCount"] for r in values))})

selected_dir=OUT/"selected"; selected_dir.mkdir(exist_ok=True); selected_seed=selected["trainingSeed"]
shutil.copy2(OUT/f"seed-{selected_seed}/model-final.zip",selected_dir/"model-final.zip"); shutil.copy2(OUT/f"seed-{selected_seed}/preprocessing.v2.json",selected_dir/"preprocessing.v2.json"); shutil.copy2(OUT/"experiment-manifest.json",selected_dir/"experiment-manifest.json")
selection={"selectedTrainingSeed":selected_seed,"rule":config["selectionRule"],"selectedMetrics":selected,"warning":"Validation-selected performance is not an unbiased estimate of frozen final performance.","checkpoint":"research_rl/artifacts/generalization-v1/selected/model-final.zip"}; (selected_dir/"selection.json").write_text(json.dumps(selection,indent=2)+"\n")
summary={"schemaVersion":1,"modelSummary":model_summary,"conditionSummary":condition_summary,"scenarioSeedVariability":scenario_seed_summary,"behaviorSummary":behavior_summary,"selection":selection,"capacityLimitation":"Room capacity >1 is unsupported by the standalone simulator's single-active-service room state and was not fabricated."}; (OUT/"summary.json").write_text(json.dumps(summary,indent=2)+"\n")

def write_csv(name,records):
 if not records:return
 normalized=[]
 for record in records: normalized.append({k:json.dumps(v) if isinstance(v,(list,dict)) else v for k,v in record.items()})
 with (OUT/name).open("w",newline="") as stream: writer=csv.DictWriter(stream,fieldnames=list(normalized[0])); writer.writeheader(); writer.writerows(normalized)
write_csv("training-summary.csv",[{k:v for k,v in r.items() if k!="optimizerDiagnostics"} for r in training]); write_csv("validation.csv",rows); write_csv("behavior.csv",behavior); write_csv("model-selection.csv",model_summary); write_csv("condition-summary.csv",condition_summary); write_csv("scenario-seed-variability.csv",scenario_seed_summary); write_csv("behavior-summary.csv",behavior_summary)

def chart(filename,title,series,ylabel):
 labels=list(series); values=np.asarray(list(series.values()),float); width=max(900,52*len(values)+140); height=500; lo=min(0.,float(values.min())); hi=max(0.,float(values.max())); span=max(1e-12,hi-lo); zero=45+hi/span*360; bw=(width-140)/max(1,len(values)); parts=[]
 for i,(label,value) in enumerate(zip(labels,values)):
  x=90+i*bw+bw*.12; y=45+(hi-value)/span*360; top=min(y,zero); parts.append(f'<rect x="{x:.1f}" y="{top:.1f}" width="{bw*.76:.1f}" height="{max(1,abs(y-zero)):.1f}" fill="#2563eb"/><text x="{x+bw*.38:.1f}" y="430" text-anchor="middle" font-size="8" font-family="sans-serif">{label}</text>')
 (OUT/filename).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}"><rect width="100%" height="100%" fill="white"/><text x="{width/2}" y="24" text-anchor="middle" font-family="sans-serif">{title}</text><text x="14" y="250" transform="rotate(-90 14 250)" text-anchor="middle" font-size="11">{ylabel}</text><line x1="90" y1="{zero}" x2="{width-30}" y2="{zero}" stroke="#64748b"/>{"".join(parts)}</svg>')
chart("training-seed-variability.svg","In-distribution mean waiting by initialization seed",{str(r["trainingSeed"]):r["idMeanWaitingMs"]/1000 for r in model_summary},"seconds")
chart("id-waiting-comparison.svg","In-distribution Candidate PPO versus baselines",{f'{r["conditionId"][:8]}-PPO':r["candidateMeanWaitingMs"]/1000 for r in condition_summary if r["distribution"]=="ID"}|{f'{r["conditionId"][:8]}-SYS':r["systemMeanWaitingMs"]/1000 for r in condition_summary if r["distribution"]=="ID"},"seconds")
chart("ood-waiting-comparison.svg","OOD Candidate PPO versus SYSTEM",{f'{r["conditionId"][:10]}-P':r["candidateMeanWaitingMs"]/1000 for r in condition_summary if r["distribution"]=="OOD"}|{f'{r["conditionId"][:10]}-S':r["systemMeanWaitingMs"]/1000 for r in condition_summary if r["distribution"]=="OOD"},"seconds")
chart("paired-system-differences.svg","Candidate PPO minus SYSTEM",{r["conditionId"]:r["candidateMinusSystemMeanMs"]/1000 for r in condition_summary},"seconds")
chart("action-agreement.svg","Identical-state first-action agreement with SYSTEM",{f'{r["trainingSeed"]}-{r["distribution"]}':r["physicalAgreementRate"] for r in behavior_summary if r["policy"]=="CANDIDATE_PPO"},"rate")
id_diff=mean(r["candidateMinusSystemMeanMs"] for r in condition_summary if r["distribution"]=="ID"); chart("generalization-degradation.svg","Mean PPO minus SYSTEM: ID versus OOD",{"ID":id_diff/1000,"OOD":mean(r["candidateMinusSystemMeanMs"] for r in condition_summary if r["distribution"]=="OOD")/1000},"seconds")
curve={}
for item in training:
 for index,diagnostic in enumerate(item["optimizerDiagnostics"]): curve[f'{item["initializationSeed"]}-{(index+1)*512}']=diagnostic["ppoMetrics"].get("train/value_loss",0)
chart("multi-seed-learning-curves.svg","Multi-seed rollout value loss",curve,"value loss")
print(json.dumps({"selection":selection,"models":model_summary,"behavior":behavior_summary},indent=2))
