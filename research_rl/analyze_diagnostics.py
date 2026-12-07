"""Aggregate ablation, gradient, validation, and action-representation diagnostics."""
from __future__ import annotations
import csv
import json
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/"research_rl/artifacts/diagnostics-v1"; reports=json.loads((OUT/"combined.json").read_text())
metrics=["averageWaitingTimeMs","p95WaitingTimeMs","averageLengthOfStayMs","throughputPerSimHour","averageRoomUtilizationPct","episodeReward"]
summary=[]
for report in reports:
    rows=report["validation"]; scenario=[]
    for profile in ["HOMOGENEOUS","HETEROGENEOUS"]:
      for workflow in ["INDEPENDENT","SEQUENTIAL","PARTIAL"]:
        group=[r for r in rows if r["profile"]==profile and r["workflow"]==workflow]
        ppo=[r for r in group if r["policy"]=="PPO"]
        item={"profile":profile,"workflow":workflow,"PPO":{m:float(np.mean([r[m] for r in ppo])) for m in metrics}}
        for baseline in ["RANDOM_VALID","SYSTEM"]:
          base=[r for r in group if r["policy"]==baseline]; item[f"ppoMinus{baseline}"]={m:float(np.mean([p[m]-b[m] for p,b in zip(ppo,base)])) for m in metrics}
        scenario.append(item)
    summary.append({"name":report["name"],"timesteps":report["timesteps"],"durationSeconds":report["durationSeconds"],"reward":{k:v for k,v in report["reward"].items() if k!="rewardByElapsedAndQueue"},"optimizerFinal":report["optimizer"][-1],"scenarios":scenario})

try:
  import torch
  from sb3_contrib import MaskablePPO
  from hospital_routing_env import HospitalRoutingEnv
  from preprocessing import FeatureAwareObservation
except ModuleNotFoundError:
  cached=json.loads((OUT/"summary.json").read_text())["actionRepresentation"]
  action_audit=cached; probability_rows=cached["rows"]
else:
  model=MaskablePPO.load(ROOT/"research_rl/artifacts/smoke-v1/model-final",device="cpu"); base=HospitalRoutingEnv({"patientCount":20,"workflow":"INDEPENDENT","processingProfile":"HETEROGENEOUS"},timeout_seconds=30); env=FeatureAwareObservation(base)
  probability_rows=[]; permutation_matches=0; count=0
  try:
    obs,_=env.reset(seed=32000001); done=False
    while not done and count<100:
      mask=env.action_masks(); tensor=torch.as_tensor(obs[None],device=model.device); probs=model.policy.get_distribution(tensor,action_masks=mask[None]).distribution.probs.detach().cpu().numpy()[0]
      stressed=obs.copy(); room_base=1+32*7
      for i in range(128): stressed[room_base+i*8+5]=min(1.0,stressed[room_base+i*8+5]+.1); stressed[room_base+i*8+6]=min(1.0,stressed[room_base+i*8+6]+.1)
      stressed_probs=model.policy.get_distribution(torch.as_tensor(stressed[None],device=model.device),action_masks=mask[None]).distribution.probs.detach().cpu().numpy()[0]
      permutation=np.arange(len(mask))[::-1]; permuted_mask=mask[permutation]; permuted_probs=model.policy.get_distribution(tensor,action_masks=permuted_mask[None]).distribution.probs.detach().cpu().numpy()[0]
      original=int(np.argmax(probs)); permuted_numeric=int(np.argmax(permuted_probs)); interpreted_physical=int(permutation[permuted_numeric]); permutation_matches+=int(original==interpreted_physical)
      probability_rows.append({"validCount":int(mask.sum()),"selectedIndex":original,"entropy":float(-(probs[probs>0]*np.log(probs[probs>0])).sum()),"queueWorkloadSensitivityL1":float(np.abs(probs-stressed_probs).sum()),"permutedPhysicalIndex":interpreted_physical}); count+=1
      obs,_,done,_,_=env.step(original)
  finally: env.close()
  action_audit={"observations":count,"permutationPhysicalSelectionMatchRate":permutation_matches/count,"meanQueueWorkloadSensitivityL1":float(np.mean([r["queueWorkloadSensitivityL1"] for r in probability_rows])),"meanEntropy":float(np.mean([r["entropy"] for r in probability_rows])),"rows":probability_rows,"structuralFinding":"Frozen scenarios share catalog indices, but index meaning changes when compatible room configuration/order changes; observations contain no explicit per-index candidate embedding."}
smoke=json.loads((ROOT/"research_rl/artifacts/smoke-v1/validation-summary.json").read_text())["scenarioMeans"]
smoke_scenarios=[]
for scenario in smoke:
  smoke_scenarios.append({"profile":scenario["profile"],"workflow":scenario["workflow"],"PPO":scenario["PPO"],"ppoMinusRANDOM_VALID":{m:scenario["PPO"][m]-scenario["RANDOM_VALID"][m] for m in metrics},"ppoMinusSYSTEM":{m:scenario["PPO"][m]-scenario["SYSTEM"][m] for m in metrics}})
result={"schemaVersion":1,"ablations":summary,"originalSmokeV1":{"validationSeeds":[32000001,32000002,32000003],"scenarios":smoke_scenarios},"actionRepresentation":action_audit}; (OUT/"summary.json").write_text(json.dumps(result,indent=2)+"\n")

with (OUT/"ablation-summary.csv").open("w",newline="") as stream:
  fields=["name","timesteps","durationSeconds","rewardMean","rewardStd","episodeReturnMean","returnMean","valuePredictionMean","valueErrorStd","policyDeltaNorm","valueDeltaNorm","preClipGradientMean","gradientClipFrequency","valueLoss","explainedVariance","approxKl","clipFraction","entropyLoss"]
  writer=csv.DictWriter(stream,fieldnames=fields); writer.writeheader()
  for item in summary:
    reward=item["reward"]; optimizer=item["optimizerFinal"]; ppo=optimizer["ppoMetrics"]
    writer.writerow({"name":item["name"],"timesteps":item["timesteps"],"durationSeconds":item["durationSeconds"],"rewardMean":reward["transformed"]["mean"],"rewardStd":reward["transformed"]["std"],"episodeReturnMean":reward["episodeReturns"]["mean"],"returnMean":optimizer["returns"]["mean"],"valuePredictionMean":optimizer["valuePredictions"]["mean"],"valueErrorStd":optimizer["valueErrors"]["std"],"policyDeltaNorm":optimizer["parameterDeltaNorm"]["policy"],"valueDeltaNorm":optimizer["parameterDeltaNorm"]["value"],"preClipGradientMean":optimizer["preClipGradientNorm"]["mean"],"gradientClipFrequency":optimizer["gradientClipFrequency"],"valueLoss":ppo["train/value_loss"],"explainedVariance":ppo["train/explained_variance"],"approxKl":ppo["train/approx_kl"],"clipFraction":ppo["train/clip_fraction"],"entropyLoss":ppo["train/entropy_loss"]})
with (OUT/"validation-summary.csv").open("w",newline="") as stream:
  fields=["name","profile","workflow","ppoWaitingMs","ppoMinusSystemWaitingMs","ppoMinusRandomWaitingMs","ppoReward","ppoMinusSystemReward"]
  writer=csv.DictWriter(stream,fieldnames=fields); writer.writeheader()
  for item in summary:
    for scenario in item["scenarios"]:
      writer.writerow({"name":item["name"],"profile":scenario["profile"],"workflow":scenario["workflow"],"ppoWaitingMs":scenario["PPO"]["averageWaitingTimeMs"],"ppoMinusSystemWaitingMs":scenario["ppoMinusSYSTEM"]["averageWaitingTimeMs"],"ppoMinusRandomWaitingMs":scenario["ppoMinusRANDOM_VALID"]["averageWaitingTimeMs"],"ppoReward":scenario["PPO"]["episodeReward"],"ppoMinusSystemReward":scenario["ppoMinusSYSTEM"]["episodeReward"]})
  for scenario in smoke_scenarios:
    writer.writerow({"name":"SMOKE_V1","profile":scenario["profile"],"workflow":scenario["workflow"],"ppoWaitingMs":scenario["PPO"]["averageWaitingTimeMs"],"ppoMinusSystemWaitingMs":scenario["ppoMinusSYSTEM"]["averageWaitingTimeMs"],"ppoMinusRandomWaitingMs":scenario["ppoMinusRANDOM_VALID"]["averageWaitingTimeMs"],"ppoReward":scenario["PPO"]["episodeReward"],"ppoMinusSystemReward":scenario["ppoMinusSYSTEM"]["episodeReward"]})
with (OUT/"action-preference.csv").open("w",newline="") as stream:
  fields=["validCount","selectedIndex","entropy","queueWorkloadSensitivityL1","permutedPhysicalIndex"]
  writer=csv.DictWriter(stream,fieldnames=fields); writer.writeheader(); writer.writerows(probability_rows)

def svg_bars(filename,title,series,y_label="value"):
  width,height=1000,500; labels=list(series); values=np.asarray([series[x] for x in labels],dtype=float); lo=min(0.0,float(values.min())); hi=max(0.0,float(values.max())); span=max(1e-12,hi-lo); left,top,bottom=85,45,430; plot_height=bottom-top; bar_width=820/max(1,len(values)); zero=top+(hi/span)*plot_height
  bars=[]
  for i,(label,value) in enumerate(zip(labels,values)):
    x=left+i*bar_width+bar_width*.15; y=top+(hi-value)/span*plot_height; bar_top=min(y,zero); bar_height=max(1,abs(y-zero)); color="#2563eb" if value>=0 else "#dc2626"
    bars.append(f'<rect x="{x:.1f}" y="{bar_top:.1f}" width="{bar_width*.7:.1f}" height="{bar_height:.1f}" fill="{color}"/><text x="{x+bar_width*.35:.1f}" y="{bottom+18}" text-anchor="middle" font-size="10" font-family="sans-serif">{label}</text><text x="{x+bar_width*.35:.1f}" y="{bar_top-4:.1f}" text-anchor="middle" font-size="9" font-family="sans-serif">{value:.3g}</text>')
  text=f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}"><rect width="100%" height="100%" fill="white"/><text x="500" y="24" text-anchor="middle" font-family="sans-serif">{title}</text><text x="16" y="250" transform="rotate(-90 16 250)" text-anchor="middle" font-size="11" font-family="sans-serif">{y_label}</text><line x1="{left}" y1="{zero:.1f}" x2="930" y2="{zero:.1f}" stroke="#64748b"/>{"".join(bars)}</svg>'
  (OUT/filename).write_text(text)

svg_bars("reward-return-distribution.svg","Transformed reward and episode-return scale",{f'{x["name"]} reward':x["reward"]["transformed"]["std"] for x in summary}|{f'{x["name"]} episode':abs(x["reward"]["episodeReturns"]["mean"]) for x in summary},"magnitude")
svg_bars("value-prediction-target.svg","Final value prediction versus return target",{f'{x["name"]} pred':x["optimizerFinal"]["valuePredictions"]["mean"] for x in summary}|{f'{x["name"]} target':x["optimizerFinal"]["returns"]["mean"] for x in summary})
svg_bars("gradient-norm.svg","Final pre-clip gradient norm",{x["name"]:x["optimizerFinal"]["preClipGradientNorm"]["mean"] for x in summary})
svg_bars("kl-clip.svg","Approximate KL and clip fraction",{f'{x["name"]} KL':x["optimizerFinal"]["ppoMetrics"]["train/approx_kl"] for x in summary}|{f'{x["name"]} clip':x["optimizerFinal"]["ppoMetrics"]["train/clip_fraction"] for x in summary})
svg_bars("entropy-valid-actions.svg","Policy entropy and valid-action count",{"mean entropy":action_audit["meanEntropy"],"mean valid actions":float(np.mean([r["validCount"] for r in probability_rows]))})
index_counts={str(index):sum(row["selectedIndex"]==index for row in probability_rows) for index in sorted({row["selectedIndex"] for row in probability_rows})}; svg_bars("action-index-preference.svg","Greedy action-index preference over 100 decisions",index_counts,"selection count")
waiting={f'{x["name"]}-{i+1}':s["PPO"]["averageWaitingTimeMs"] for x in summary for i,s in enumerate(x["scenarios"])}; waiting.update({f'SMOKE-{i+1}':s["PPO"]["averageWaitingTimeMs"] for i,s in enumerate(smoke_scenarios)}); svg_bars("waiting-comparison.svg","PPO mean waiting time by ablation and scenario",waiting,"milliseconds")
print(json.dumps(result,indent=2))
