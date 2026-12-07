"""Phase AI-3C multi-seed training and ID/OOD validation."""
from __future__ import annotations
import json,random,shutil,time
from pathlib import Path
import gymnasium as gym
import numpy as np
import torch
from sb3_contrib import MaskablePPO
from stable_baselines3.common.logger import configure
from candidate_policy import CandidateAwarePolicy
from diagnostic_experiments import DiagnosticPPO
from hospital_routing_env import HospitalRoutingEnv
from train_candidate_ppo import NormalizedReturnReward, SCENARIOS

ROOT=Path(__file__).resolve().parents[1]; CONFIG=json.loads((ROOT/"research_rl/generalization-config.v1.json").read_text()); OUT=ROOT/CONFIG["outputDirectory"]

class FixedScenarioCycle(gym.Wrapper):
    def __init__(self,env): super().__init__(env); self.index=0
    def reset(self,**kwargs):
        profile,workflow=SCENARIOS[self.index%len(SCENARIOS)]; seed=CONFIG["trainingScenarioSeeds"]["start"]+(self.index%CONFIG["trainingScenarioSeeds"]["count"]); self.unwrapped.config={"patientCount":100,"workflow":workflow,"processingProfile":profile}; self.index+=1; return self.env.reset(seed=seed)
    def action_masks(self): return self.env.action_masks()

def seed_sets_are_safe():
    groups=[set(CONFIG["modelInitializationSeeds"]),set(range(CONFIG["trainingScenarioSeeds"]["start"],CONFIG["trainingScenarioSeeds"]["start"]+CONFIG["trainingScenarioSeeds"]["count"])),set(CONFIG["inDistributionValidationSeeds"]),set(CONFIG["outOfDistributionValidationSeeds"]),set(range(CONFIG["frozenFinalEvaluationSeedsExcluded"]["start"],CONFIG["frozenFinalEvaluationSeedsExcluded"]["start"]+CONFIG["frozenFinalEvaluationSeedsExcluded"]["count"]))]
    return all(groups[i].isdisjoint(groups[j]) for i in range(len(groups)) for j in range(i+1,len(groups)))

def train(seed):
    directory=OUT/f"seed-{seed}"; directory.mkdir(parents=True,exist_ok=True); random.seed(seed); np.random.seed(seed); torch.manual_seed(seed); torch.use_deterministic_algorithms(True)
    if (directory/"training-summary.json").exists() and (directory/"model-final.zip").exists(): return json.loads((directory/"training-summary.json").read_text())
    base=HospitalRoutingEnv(timeout_seconds=30,observation_schema=2); reward=NormalizedReturnReward(base,**{k:v for k,v in CONFIG["rewardTransform"].items() if k!="type"}); env=FixedScenarioCycle(reward); hp=CONFIG["hyperparameters"]
    model=DiagnosticPPO(CandidateAwarePolicy,env,learning_rate=hp["learningRate"],gamma=hp["gamma"],n_steps=hp["nSteps"],batch_size=hp["batchSize"],ent_coef=hp["entropyCoefficient"],seed=seed,device="cpu",verbose=0); model.save(directory/"model-initial"); model.set_logger(configure(str(directory/"sb3-log"),["csv","json"])); started=time.perf_counter(); model.learn(CONFIG["trainingTimestepsPerModel"]); duration=time.perf_counter()-started; model.save(directory/"model-final"); env.close()
    loaded=MaskablePPO.load(directory/"model-final",device="cpu"); probe=HospitalRoutingEnv(observation_schema=2)
    try:
        obs,_=probe.reset(seed=CONFIG["inDistributionValidationSeeds"][0]); before,_=model.predict(obs,deterministic=True,action_masks=probe.action_masks()); after,_=loaded.predict(obs,deterministic=True,action_masks=probe.action_masks())
    finally: probe.close()
    if int(before)!=int(after): raise RuntimeError("Checkpoint reload prediction mismatch")
    metadata={"schemaVersion":2,"candidateFeatures":12,"globalFeatures":8,"maxCandidates":4096,"rawIdentifiers":False}; (directory/"preprocessing.v2.json").write_text(json.dumps(metadata,indent=2)+"\n"); shutil.copy2(ROOT/"research_rl/generalization-config.v1.json",directory/"experiment-config.snapshot.json")
    summary={"initializationSeed":seed,"actualTimesteps":model.num_timesteps,"durationSeconds":duration,"completedEpisodes":len(reward.episodes),"meanRawEpisodeReward":float(np.mean(reward.episodes)),"invalidActions":0,"reloadParity":"PASS","optimizerDiagnostics":model.optimizer_diagnostics,"checkpoint":str((directory/"model-final.zip").relative_to(ROOT))}; (directory/"training-summary.json").write_text(json.dumps(summary,indent=2)+"\n"); return summary

def definitions():
    values=[]
    for profile,workflow in SCENARIOS: values.append({"distribution":"ID","conditionId":f"{profile}_{workflow}","patientCount":100,"workflow":workflow,"processingProfile":profile})
    values.extend({"distribution":"OOD","conditionId":item["id"],**{k:v for k,v in item.items() if k!="id"}} for item in CONFIG["oodScenarios"])
    return values

def metric(info,total):
    m=info["episodeResult"]["metrics"]; return {"averageWaitingTimeMs":m["averageWaitingTimeMs"],"p95WaitingTimeMs":m["p95WaitingTimeMs"],"maxWaitingTimeMs":m["maxWaitingTimeMs"],"averageLengthOfStayMs":m["averageLengthOfStayMs"],"throughputPerSimHour":m["throughputPerSimHour"],"averageRoomUtilizationPct":m["averageRoomUtilizationPct"],"completedPatientCount":m["completedPatientCount"],"episodeReward":total,"invalidActions":0}

def fast_distribution(model,obs,mask):
    tensor={key:torch.as_tensor(value,device=model.device).unsqueeze(0) for key,value in obs.items()}
    with torch.no_grad(): distribution=model.policy.get_distribution(tensor,mask[None])
    return tensor,distribution

def evaluate(policy_name,model,training_seed):
    env=HospitalRoutingEnv(observation_schema=2 if model else 1,timeout_seconds=30); rows=[]
    try:
      for definition in definitions():
        seeds=CONFIG["inDistributionValidationSeeds"] if definition["distribution"]=="ID" else CONFIG["outOfDistributionValidationSeeds"]
        config={k:v for k,v in definition.items() if k not in ["distribution","conditionId"]}; env.config=config
        for seed in seeds:
          obs,info=env.reset(seed=seed); total=0.; done=False
          while not done:
            if model: _,distribution=fast_distribution(model,obs,env.action_masks()); action=int(torch.argmax(distribution.distribution.probs,dim=1).item()); obs,reward,done,_,info=env.step(action)
            else: obs,reward,done,_,info=env.policy_step(policy_name)
            total+=reward
          rows.append({"distribution":definition["distribution"],"conditionId":definition["conditionId"],"workflow":definition["workflow"],"processingProfile":definition["processingProfile"],"scenarioSeed":seed,"policy":policy_name,"trainingSeed":training_seed,**metric(info,total)})
    finally: env.close()
    return rows

def behavior(policy_name,model,training_seed):
    candidate=HospitalRoutingEnv(observation_schema=2,timeout_seconds=30); system=HospitalRoutingEnv(observation_schema=1,timeout_seconds=30); rows=[]
    try:
      for definition in definitions():
        seeds=CONFIG["inDistributionValidationSeeds"] if definition["distribution"]=="ID" else CONFIG["outOfDistributionValidationSeeds"]
        config={k:v for k,v in definition.items() if k not in ["distribution","conditionId"]}; candidate.config=config; system.config=config
        for seed in seeds:
          obs,info=candidate.reset(seed=seed); _,system_info=system.reset(seed=seed); mask=candidate.action_masks(); tensor,distribution=fast_distribution(model,obs,mask); probs=distribution.distribution.probs.detach().cpu().numpy()[0]; logits=model.policy.candidate_logits(tensor).detach().cpu().numpy()[0]; action=int(np.argmax(probs)); physical=info["actionCatalog"][action]; _,_,_,_,system_after=system.policy_step("SYSTEM"); system_action=system_after["selectedAction"]; valid=np.flatnonzero(mask); permutation=np.arange(len(mask))[::-1]; perm={"global":obs["global"],"candidates":obs["candidates"][permutation],"presence_mask":obs["presence_mask"][permutation],"valid_mask":obs["valid_mask"][permutation]}; _,pd=fast_distribution(model,perm,mask[permutation]); pp=pd.distribution.probs.detach().cpu().numpy()[0]; selected_wait=float(obs["candidates"][action,0]*90000); min_wait=float(obs["candidates"][valid,0].min()*90000)
          sensitivities={}
          for label,feature in [("queue",1),("workload",2),("processingDuration",3)]:
            changed={key:value.copy() for key,value in obs.items()}; changed["candidates"][valid,feature]+=.1; _,changed_distribution=fast_distribution(model,changed,mask); changed_probs=changed_distribution.distribution.probs.detach().cpu().numpy()[0]; sensitivities[f"{label}SensitivityL1"]=float(np.abs(probs-changed_probs).sum())
          availability=0.
          if len(valid)>1:
            reduced=mask.copy(); reduced[valid[0]]=False; _,reduced_distribution=fast_distribution(model,obs,reduced); availability=float(np.abs(probs-reduced_distribution.distribution.probs.detach().cpu().numpy()[0]).sum())
          rows.append({"distribution":definition["distribution"],"conditionId":definition["conditionId"],"scenarioSeed":seed,"policy":policy_name,"trainingSeed":training_seed,"candidateCount":int(obs["presence_mask"].sum()),"validCount":int(mask.sum()),"physicalAgreement":physical==system_action,"selectedMinimumWait":bool(np.isclose(selected_wait,min_wait)),"higherWaitThanSystem":selected_wait>min_wait+1e-6,"estimatedWaitGapSeconds":selected_wait-min_wait,"entropy":float(-(probs[probs>0]*np.log(probs[probs>0])).sum()),"scoreMean":float(logits[valid].mean()),"scoreStd":float(logits[valid].std()),"availabilitySensitivityL1":availability,**sensitivities,"permutationMaxError":float(np.max(np.abs(probs-pp[permutation])))})
    finally: candidate.close(); system.close()
    return rows

def main():
    if not seed_sets_are_safe(): raise RuntimeError("Experiment seed groups overlap")
    OUT.mkdir(parents=True,exist_ok=True); shutil.copy2(ROOT/"research_rl/generalization-config.v1.json",OUT/"experiment-manifest.json")
    summaries=[]; all_validation=[]; all_behavior=[]
    for seed in CONFIG["modelInitializationSeeds"]:
      summaries.append(train(seed)); model=MaskablePPO.load(OUT/f"seed-{seed}/model-final",device="cpu"); all_validation.extend(evaluate("CANDIDATE_PPO",model,seed)); all_behavior.extend(behavior("CANDIDATE_PPO",model,seed)); (OUT/"validation.partial.json").write_text(json.dumps(all_validation,indent=2)+"\n")
    historical=MaskablePPO.load(ROOT/"research_rl/artifacts/candidate-v2/model-final",device="cpu"); all_validation.extend(evaluate("CANDIDATE_B3B2",historical,31000001)); all_behavior.extend(behavior("CANDIDATE_B3B2",historical,31000001)); all_validation.extend(evaluate("SYSTEM",None,None)); all_validation.extend(evaluate("RANDOM_VALID",None,None))
    (OUT/"training.json").write_text(json.dumps(summaries,indent=2)+"\n"); (OUT/"validation.json").write_text(json.dumps(all_validation,indent=2)+"\n"); (OUT/"behavior.json").write_text(json.dumps(all_behavior,indent=2)+"\n")
    print(json.dumps({"models":len(summaries),"validationRows":len(all_validation),"behaviorRows":len(all_behavior)},indent=2))

if __name__=="__main__": main()
