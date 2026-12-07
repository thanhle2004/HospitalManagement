"""Create Phase AI-3D.1 evidence matrix, tables, and SVG diagnostics."""
from __future__ import annotations
import csv,json,math
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/"research_rl/artifacts/bifurcation-v1"; summary=json.loads((OUT/"summary.json").read_text()); states=json.loads((OUT/"common-states.json").read_text()); training=json.loads((ROOT/"research_rl/artifacts/generalization-v1/training.json").read_text())
seeds=[str(x) for x in summary["config"]["checkpointSeeds"]]

margin=[]
for seed in seeds:
 for tie in [True,False]:
  values=[s["predictions"][seed]["topMargin"] for s in states if (s["minimumTieCount"]>1)==tie and math.isfinite(s["predictions"][seed]["topMargin"])]
  margin.append({"modelSeed":int(seed),"tieState":tie,"mean":float(np.mean(values)),"median":float(np.median(values)),"q05":float(np.quantile(values,.05)),"q95":float(np.quantile(values,.95))})
tie_preferences=[]
for seed in seeds:
 tied=[s for s in states if s["minimumTieCount"]>1]; choices={}
 for state in tied:
  action=state["predictions"][seed]["selectedAction"]; key=f'{action["visitStepId"]}/{action["roomId"]}'; choices[key]=choices.get(key,0)+1
 for action,count in sorted(choices.items()): tie_preferences.append({"modelSeed":int(seed),"physicalAction":action,"count":count,"rate":count/len(tied)})

good={410001,410002}; poor={410003,410004}; strata=[]
for label,members in [("GOOD",good),("POOR",poor),("INTERMEDIATE",{410005})]:
 for tie in [True,False]:
  rows=[r for r in summary["modelBehavior"] if r["modelSeed"] in members and r["tieState"]==tie]; strata.append({"stratum":label,"tieState":tie,"systemAgreementRate":float(np.mean([r["systemAgreementRate"] for r in rows])),"minimumWaitSelectionRate":float(np.mean([r["minimumWaitSelectionRate"] for r in rows])),"meanTopMargin":float(np.mean([r["meanTopMargin"] for r in rows]))})

evidence=[
 {"hypothesis":"H1 Tie-breaking explains most performance bifurcation","classification":"NOT SUPPORTED","evidence":"Tie frequency is 57.5%, but good seed 410001 agrees with SYSTEM inside ties less often than poor seed 410004. Large good/poor separation persists outside ties.","limitation":"No exact snapshot counterfactual, so individual tie consequences are observational."},
 {"hypothesis":"H2 Poor models systematically choose higher-wait candidates outside ties","classification":"SUPPORTED","evidence":"Outside-tie minimum-wait rates: good seeds 92.5% and 81.6%; poor seeds 50.5% and 65.8%. Outside a tie, SYSTEM agreement equals minimum-wait selection.","limitation":"Common states include four trajectory sources; this supports behavioral association, not training causality."},
 {"hypothesis":"H3 Deterministic argmax amplifies small score differences","classification":"SUPPORTED","evidence":"Tie-state top margins average 0.004–0.025 and action agreement can be low despite small JS divergence. Exactly equal scores select the lowest numeric valid index.","limitation":"This explains discrete choice instability, but H2 shows it is not the sole performance mechanism."},
 {"hypothesis":"H4 Scenario ordering or RNG coupling creates training bias","classification":"INCONCLUSIVE","evidence":"Scenario sequence and TypeScript seeds are identical. One seed controls initialization, action sampling, and minibatch shuffling, so those effects are confounded.","limitation":"No factorial RNG-isolation rerun was authorized."},
 {"hypothesis":"H5 Reward normalization produces materially different learning targets","classification":"INCONCLUSIVE","evidence":"Online normalization is trajectory-dependent, but running normalization statistics were not persisted for AI-3C. Final value metrics are similar across runs.","limitation":"Historical normalization targets cannot be reconstructed exactly."},
 {"hypothesis":"H6 Candidate features omit information needed for consequential ties","classification":"INCONCLUSIVE","evidence":"Tied same-service rooms often have identical observable workload features, and differing tie agreement does not track performance monotonically.","limitation":"Without exact snapshot/fork replay, downstream consequences of alternative tied rooms cannot be established."},
 {"hypothesis":"H7 Training budget is insufficient for robust convergence","classification":"INCONCLUSIVE","evidence":"At 10,240 steps all critics fit well but final actors bifurcate substantially.","limitation":"No controlled longer-budget experiment was run in this diagnostic-only phase."}
]
summary.update({"marginDistribution":margin,"tiePreferences":tie_preferences,"performanceStrata":strata,"rootCauseEvidence":evidence,"overallTieFrequency":sum(s["minimumTieCount"]>1 for s in states)/len(states),"sourceCounts":{source:sum(s["source"]==source for s in states) for source in summary["config"]["trajectorySources"]}}); (OUT/"summary.json").write_text(json.dumps(summary,indent=2)+"\n")

def write_csv(name,records):
 with (OUT/name).open("w",newline="") as stream: writer=csv.DictWriter(stream,fieldnames=list(records[0])); writer.writeheader(); writer.writerows(records)
write_csv("score-margins.csv",margin); write_csv("tie-preferences.csv",tie_preferences); write_csv("performance-strata.csv",strata); write_csv("evidence-matrix.csv",evidence)

def bars(filename,title,series,ylabel):
 labels=list(series); values=np.asarray(list(series.values()),float); width=max(900,62*len(values)+140); lo=min(0.,float(values.min())); hi=max(0.,float(values.max())); span=max(1e-12,hi-lo); zero=45+hi/span*360; bw=(width-140)/max(1,len(values)); parts=[]
 for i,(label,value) in enumerate(zip(labels,values)):
  x=90+i*bw+bw*.12; y=45+(hi-value)/span*360; top=min(y,zero); parts.append(f'<rect x="{x:.1f}" y="{top:.1f}" width="{bw*.76:.1f}" height="{max(1,abs(y-zero)):.1f}" fill="#2563eb"/><text x="{x+bw*.38:.1f}" y="430" text-anchor="middle" font-size="8">{label}</text>')
 (OUT/filename).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="500"><rect width="100%" height="100%" fill="white"/><text x="{width/2}" y="24" text-anchor="middle">{title}</text><text x="14" y="250" transform="rotate(-90 14 250)" text-anchor="middle">{ylabel}</text><line x1="90" y1="{zero}" x2="{width-30}" y2="{zero}" stroke="#64748b"/>{"".join(parts)}</svg>')
def heatmap(filename,title,key):
 lookup={(str(r["leftSeed"]),str(r["rightSeed"])):r[key] for r in summary["pairwise"]}; cell=90; parts=[]
 values=list(lookup.values()); lo=min(values); hi=max(values); span=max(1e-12,hi-lo)
 for y,left in enumerate(seeds):
  for x,right in enumerate(seeds):
   pair=(left,right) if int(left)<=int(right) else (right,left); value=lookup[pair]; shade=int(245-180*(value-lo)/span); parts.append(f'<rect x="{120+x*cell}" y="{60+y*cell}" width="{cell}" height="{cell}" fill="rgb({shade},{shade},255)"/><text x="{165+x*cell}" y="{108+y*cell}" text-anchor="middle" font-size="11">{value:.3f}</text>')
 for i,seed in enumerate(seeds): parts.append(f'<text x="{165+i*cell}" y="45" text-anchor="middle">{seed}</text><text x="105" y="{108+i*cell}" text-anchor="end">{seed}</text>')
 (OUT/filename).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="650" height="550"><rect width="100%" height="100%" fill="white"/><text x="325" y="20" text-anchor="middle">{title}</text>{"".join(parts)}</svg>')
heatmap("pairwise-agreement.svg","Pairwise physical-action agreement","actionAgreementRate"); heatmap("pairwise-divergence.svg","Pairwise Jensen-Shannon divergence","meanJensenShannon")
bars("tie-frequency.svg","Minimum-wait tie frequency by profile/workflow/stage",{f'{r["profile"][:3]}-{r["workflow"][:3]}-{r["episodeStage"][0]}':r["tieFrequency"] for r in summary["tieBreakdown"]},"frequency")
bars("tie-choice-distribution.svg","Most frequent physical choices within tie states",{f'{r["modelSeed"]}-{r["physicalAction"][-8:]}':r["rate"] for r in tie_preferences if r["rate"]>.03},"rate")
bars("score-margin-distribution.svg","Mean top-1/top-2 score margins",{f'{r["modelSeed"]}-{"tie" if r["tieState"] else "non"}':r["mean"] for r in margin},"logit margin")
bars("system-agreement.svg","SYSTEM agreement inside and outside ties",{f'{r["modelSeed"]}-{"tie" if r["tieState"] else "non"}':r["systemAgreementRate"] for r in summary["modelBehavior"]},"agreement")
curves={}
for run in training:
 for index,item in enumerate(run["optimizerDiagnostics"]): curves[f'{run["initializationSeed"]}-{(index+1)*512}']=item["ppoMetrics"].get("train/explained_variance",0)
bars("training-dynamics.svg","Per-rollout explained variance (no intermediate policies available)",curves,"explained variance")
bars("normalization-comparison.svg","Trajectory-dependent raw episode reward by run",{str(r["initializationSeed"]):r["meanRawEpisodeReward"] for r in training},"raw reward")
(OUT/"candidate-order-report.json").write_text(json.dumps({"ordering":summary["candidateOrdering"],"equalScoreArgmax":summary["equalScoreArgmax"],"interpretation":"Probability equivariance passes. Exact equal probabilities resolve to the lowest numeric valid index, so permuting equally scored physical actions can change deterministic physical argmax without violating distribution equivariance."},indent=2)+"\n")
print(json.dumps({"states":len(states),"tieFrequency":summary["overallTieFrequency"],"strata":strata,"evidence":evidence},indent=2))
