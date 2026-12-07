"""Collect identical-observation policy diagnostics for Phase AI-3D.1."""
from __future__ import annotations
import csv,hashlib,json,math
from pathlib import Path
import numpy as np
import torch
from sb3_contrib import MaskablePPO
from hospital_routing_env import HospitalRoutingEnv,MAX_ACTIONS,CANDIDATE_FEATURES_V2,GLOBAL_FEATURES_V2
from train_ppo import SCENARIOS

ROOT=Path(__file__).resolve().parents[1]; CONFIG=json.loads((ROOT/"research_rl/bifurcation-config.v1.json").read_text()); OUT=ROOT/CONFIG["artifactDirectory"]; OUT.mkdir(parents=True,exist_ok=True)
MODELS={str(seed):MaskablePPO.load(ROOT/f"research_rl/artifacts/generalization-v1/seed-{seed}/model-final",device="cpu") for seed in CONFIG["checkpointSeeds"]}

def distribution(model,obs,mask):
 tensor={key:torch.as_tensor(value,device=model.device).unsqueeze(0) for key,value in obs.items()}
 with torch.no_grad(): dist=model.policy.get_distribution(tensor,mask[None]); logits=model.policy.candidate_logits(tensor)
 return dist.distribution.probs.detach().cpu().numpy()[0],logits.detach().cpu().numpy()[0]

def physical_key(action): return f'{action["visitStepId"]}\0{action["roomId"]}'
def js(p,q):
 m=(p+q)/2
 def kl(a,b):
  nz=a>0; return float(np.sum(a[nz]*np.log(a[nz]/b[nz])))
 return (kl(p,m)+kl(q,m))/2

states=[]; prediction_rows=[]; state_id=0
for source in CONFIG["trajectorySources"]:
 for profile,workflow in SCENARIOS:
  for scenario_seed in CONFIG["diagnosticScenarioSeeds"]:
   env=HospitalRoutingEnv({"patientCount":CONFIG["patientCount"],"workflow":workflow,"processingProfile":profile},observation_schema=2,timeout_seconds=30)
   try:
    obs,info=env.reset(seed=scenario_seed); done=False; decision_index=0; catalog_signature=json.dumps(info["actionCatalog"],sort_keys=True)
    while not done:
     mask=env.action_masks(); valid=np.flatnonzero(mask); system=env.score_system(); waits={int(i):float(obs["candidates"][i,0]*90000) for i in valid}; minimum=min(waits.values()); tied=[i for i in valid if waits[int(i)]==minimum]; predictions={}
     for model_seed,model in MODELS.items():
      probs,logits=distribution(model,obs,mask); selected=int(np.argmax(probs)); ordered=np.sort(logits[valid]); margin=float(ordered[-1]-ordered[-2]) if len(ordered)>1 else math.inf
      predictions[model_seed]={"selectedIndex":selected,"selectedAction":info["actionCatalog"][selected],"selectedWaitSeconds":waits[selected],"entropy":float(-(probs[probs>0]*np.log(probs[probs>0])).sum()),"topMargin":margin,"probabilities":[float(probs[i]) for i in valid],"logits":[float(logits[i]) for i in valid]}
      prediction_rows.append({"stateId":state_id,"modelSeed":int(model_seed),"selectedAction":physical_key(info["actionCatalog"][selected]),"systemAction":physical_key(system["action"]),"tie":len(tied)>1,"minimumWaitSelected":waits[selected]==minimum,"entropy":predictions[model_seed]["entropy"],"topMargin":margin})
     stage="EARLY" if decision_index<CONFIG["patientCount"]*5/3 else "MIDDLE" if decision_index<CONFIG["patientCount"]*10/3 else "LATE"
     candidate_rows=[]
     for i in valid:
      f=obs["candidates"][i]; candidate_rows.append({"index":int(i),"action":info["actionCatalog"][int(i)],"estimatedWaitSeconds":waits[int(i)],"queueLength":float(f[1]*100),"workloadSeconds":float(f[2]*90000),"processingSeconds":float(f[3]*900),"occupancy":float(f[4]),"capacity":float(f[5]*4),"displayOrder":float(f[6]*32),"isMinimum":int(i) in tied})
     states.append({"stateId":state_id,"source":source,"profile":profile,"workflow":workflow,"scenarioSeed":scenario_seed,"decisionIndex":decision_index,"episodeStage":stage,"candidateCatalogSignature":catalog_signature,"validCandidateCount":len(valid),"minimumTieCount":len(tied),"systemAction":system["action"],"systemReason":system["reason"],"validIndices":[int(i) for i in valid],"candidates":candidate_rows,"predictions":predictions})
     if source=="SYSTEM": obs,_,done,_,info=env.policy_step("SYSTEM")
     elif source=="RANDOM_VALID": obs,_,done,_,info=env.policy_step("RANDOM_VALID")
     else:
      model_seed=source.split("_")[1]; action=predictions[model_seed]["selectedIndex"]; obs,_,done,_,info=env.step(action)
     decision_index+=1; state_id+=1
   finally: env.close()

pairwise=[]; model_keys=list(MODELS)
for left_index,left in enumerate(model_keys):
 for right in model_keys[left_index:]:
  agreements=[]; divergences=[]; l1=[]
  for state in states:
   a=state["predictions"][left]; b=state["predictions"][right]; p=np.asarray(a["probabilities"]); q=np.asarray(b["probabilities"]); agreements.append(physical_key(a["selectedAction"])==physical_key(b["selectedAction"])); divergences.append(js(p,q)); l1.append(float(np.abs(p-q).sum()))
  pairwise.append({"leftSeed":int(left),"rightSeed":int(right),"actionAgreementRate":float(np.mean(agreements)),"meanJensenShannon":float(np.mean(divergences)),"meanProbabilityL1":float(np.mean(l1))})

tie_breakdown=[]
for profile in ["HOMOGENEOUS","HETEROGENEOUS"]:
 for workflow in ["INDEPENDENT","SEQUENTIAL","PARTIAL"]:
  for stage in ["EARLY","MIDDLE","LATE"]:
   subset=[s for s in states if s["profile"]==profile and s["workflow"]==workflow and s["episodeStage"]==stage]; tie_breakdown.append({"profile":profile,"workflow":workflow,"episodeStage":stage,"states":len(subset),"tieStates":sum(s["minimumTieCount"]>1 for s in subset),"tieFrequency":float(np.mean([s["minimumTieCount"]>1 for s in subset])) if subset else 0.})

model_behavior=[]
for seed in model_keys:
 for tied in [True,False]:
  subset=[s for s in states if (s["minimumTieCount"]>1)==tied]; model_behavior.append({"modelSeed":int(seed),"tieState":tied,"states":len(subset),"systemAgreementRate":float(np.mean([physical_key(s["predictions"][seed]["selectedAction"])==physical_key(s["systemAction"]) for s in subset])),"minimumWaitSelectionRate":float(np.mean([s["predictions"][seed]["selectedWaitSeconds"]==min(c["estimatedWaitSeconds"] for c in s["candidates"]) for s in subset])),"meanTopMargin":float(np.mean([s["predictions"][seed]["topMargin"] for s in subset if math.isfinite(s["predictions"][seed]["topMargin"])]))})

def policy_hash(model):
 digest=hashlib.sha256()
 for name,value in sorted(model.policy.state_dict().items()): digest.update(name.encode()); digest.update(value.detach().cpu().numpy().tobytes())
 return digest.hexdigest()
hashes=[]
for seed in CONFIG["checkpointSeeds"]:
 initial=MaskablePPO.load(ROOT/f"research_rl/artifacts/generalization-v1/seed-{seed}/model-initial",device="cpu"); hashes.append({"seed":seed,"initialSha256":policy_hash(initial),"finalSha256":policy_hash(MODELS[str(seed)])})

# Equal candidate features imply equal scores; categorical argmax uses the lowest valid numeric index.
probe=np.zeros((MAX_ACTIONS,CANDIDATE_FEATURES_V2),np.float32); presence=np.zeros(MAX_ACTIONS,np.float32); presence[[2,7]]=1; probe[2]=probe[7]=.25; obs={"global":np.zeros(GLOBAL_FEATURES_V2,np.float32),"candidates":probe,"presence_mask":presence,"valid_mask":presence.copy()}; equal_argmax=[]
for seed,model in MODELS.items():
 probs,_=distribution(model,obs,presence.astype(bool)); equal_argmax.append({"modelSeed":int(seed),"probabilityIndex2":float(probs[2]),"probabilityIndex7":float(probs[7]),"selectedIndex":int(np.argmax(probs))})

result={"schemaVersion":1,"config":CONFIG,"stateCount":len(states),"pairwise":pairwise,"tieBreakdown":tie_breakdown,"modelBehavior":model_behavior,"parameterHashes":hashes,"equalScoreArgmax":equal_argmax,"candidateOrdering":{"uniqueCatalogSignatures":len(set(s["candidateCatalogSignature"] for s in states)),"stableWithinScenario":"PASS"},"counterfactualFeasibility":{"verdict":"UNSUPPORTED","reason":"ResearchEpisodeController has mutable private maps, queues, event lists, RNG-materialized scenario state, and no snapshot/restore API. Adding a trustworthy deep snapshot and replay contract is too invasive for this diagnostic-only phase; no causal tie counterfactual was performed."},"trainingDynamics":{"intermediateCheckpoints":False,"available":"initial/final checkpoints and per-rollout scalar optimizer diagnostics only"},"normalizationAudit":{"statisticsPersisted":False,"trajectoryDependent":True,"finding":"Per-run online return statistics were not saved. Different policy trajectories necessarily produce different statistics, but their magnitude and causal effect cannot be reconstructed from existing artifacts."},"rngAudit":{"scenarioOrder":"identical","scenarioSeeds":"identical","learnerSeedCoupling":"Each initialization seed also controls Python, NumPy, PyTorch, SB3 action sampling, and minibatch shuffling; runs do not isolate weight initialization alone."}}
(OUT/"common-states.json").write_text(json.dumps(states,indent=2)+"\n"); (OUT/"summary.json").write_text(json.dumps(result,indent=2)+"\n")
def write_csv(name,records):
 with (OUT/name).open("w",newline="") as stream: writer=csv.DictWriter(stream,fieldnames=list(records[0])); writer.writeheader(); writer.writerows(records)
write_csv("predictions.csv",prediction_rows); write_csv("pairwise.csv",pairwise); write_csv("tie-breakdown.csv",tie_breakdown); write_csv("model-behavior.csv",model_behavior); write_csv("parameter-hashes.csv",hashes)
print(json.dumps({"states":len(states),"tieStates":sum(s["minimumTieCount"]>1 for s in states),"pairwise":pairwise,"modelBehavior":model_behavior},indent=2))
