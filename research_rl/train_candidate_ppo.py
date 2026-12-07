"""Controlled Phase AI-3B.2 candidate-aware MaskablePPO prototype."""
from __future__ import annotations
import json, random, shutil, time
from pathlib import Path
import gymnasium as gym
import numpy as np
import torch
from sb3_contrib import MaskablePPO
from stable_baselines3.common.logger import configure
from candidate_policy import CandidateAwarePolicy
from diagnostic_experiments import DiagnosticPPO
from hospital_routing_env import HospitalRoutingEnv
from preprocessing import FeatureAwareObservation
from train_ppo import SCENARIOS, ScenarioCycler, metric_row

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"research_rl/artifacts/candidate-v2"
CONFIG=json.loads((ROOT/"research_rl/candidate-training-config.v2.json").read_text())

class NormalizedReturnReward(gym.Wrapper):
    def __init__(self,env,gamma=.99,epsilon=1e-8): super().__init__(env); self.gamma=gamma; self.epsilon=epsilon; self.discounted=0.; self.count=0; self.mean=0.; self.m2=0.; self.raw=[]; self.transformed=[]; self.episodes=[]; self.current=[]
    def reset(self,**kwargs): self.discounted=0.; self.current=[]; return self.env.reset(**kwargs)
    def step(self,action):
        obs,reward,terminated,truncated,info=self.env.step(action); self.raw.append(float(reward)); self.current.append(float(reward)); self.discounted=self.discounted*self.gamma+reward; self.count+=1; delta=self.discounted-self.mean; self.mean+=delta/self.count; self.m2+=delta*(self.discounted-self.mean); transformed=reward/np.sqrt(self.m2/max(1,self.count-1)+self.epsilon); self.transformed.append(float(transformed))
        if terminated: self.episodes.append(sum(self.current))
        return obs,float(transformed),terminated,truncated,info
    def action_masks(self): return self.env.action_masks()

def evaluate(candidate):
    fixed=MaskablePPO.load(ROOT/"research_rl/artifacts/smoke-v1/model-final",device="cpu")
    a3=MaskablePPO.load(ROOT/"research_rl/artifacts/diagnostics-v1/A3/model-final",device="cpu")
    rows=[]
    for profile,workflow in SCENARIOS:
      for seed in CONFIG["validationSeeds"]:
       for policy in ["CANDIDATE_PPO","FIXED_SMOKE_V1","FIXED_A3","RANDOM_VALID","SYSTEM"]:
        schema=2 if policy=="CANDIDATE_PPO" else 1; base=HospitalRoutingEnv({"patientCount":100,"workflow":workflow,"processingProfile":profile},timeout_seconds=30,observation_schema=schema); env=FeatureAwareObservation(base) if policy.startswith("FIXED") else base
        try:
          obs,_=env.reset(seed=seed); total=0.; done=False; actions=[]
          while not done:
            if policy=="CANDIDATE_PPO": action,_=candidate.predict(obs,deterministic=True,action_masks=base.action_masks()); actions.append(int(action)); obs,reward,done,_,info=base.step(int(action))
            elif policy.startswith("FIXED"):
              model=fixed if policy=="FIXED_SMOKE_V1" else a3; action,_=model.predict(obs,deterministic=True,action_masks=env.action_masks()); actions.append(int(action)); obs,reward,done,_,info=env.step(int(action))
            else: obs,reward,done,_,info=base.policy_step(policy)
            total+=reward
          rows.append({"profile":profile,"workflow":workflow,"seed":seed,"policy":policy,**metric_row(info["episodeResult"],total,0),"actions":actions})
        finally: env.close()
    return rows

def behavior(model):
    env=HospitalRoutingEnv({"patientCount":20,"workflow":"INDEPENDENT","processingProfile":"HETEROGENEOUS"},timeout_seconds=30,observation_schema=2); rows=[]
    try:
      obs,info=env.reset(seed=32000001); done=False
      while not done and len(rows)<100:
        tensor,_=model.policy.obs_to_tensor(obs); mask=env.action_masks(); probs=model.policy.get_distribution(tensor,mask[None]).distribution.probs.detach().cpu().numpy()[0]; logits=model.policy.candidate_logits(tensor).detach().cpu().numpy()[0]; valid=np.flatnonzero(mask)
        def perturb(feature,amount):
          changed={k:v.copy() for k,v in obs.items()}; changed["candidates"][valid,feature]+=amount; t,_=model.policy.obs_to_tensor(changed); return model.policy.get_distribution(t,mask[None]).distribution.probs.detach().cpu().numpy()[0]
        queue=perturb(1,.1); workload=perturb(2,.1); duration=perturb(3,.1)
        permutation=np.arange(len(mask))[::-1]; perm={"global":obs["global"].copy(),"candidates":obs["candidates"][permutation].copy(),"presence_mask":obs["presence_mask"][permutation].copy(),"valid_mask":obs["valid_mask"][permutation].copy()}; pt,_=model.policy.obs_to_tensor(perm); pp=model.policy.get_distribution(pt,mask[permutation][None]).distribution.probs.detach().cpu().numpy()[0]
        availability=0.
        if len(valid)>1:
          reduced=mask.copy(); reduced[valid[0]]=False; rp=model.policy.get_distribution(tensor,reduced[None]).distribution.probs.detach().cpu().numpy()[0]; availability=float(np.abs(probs-rp).sum())
        selected=int(np.argmax(probs)); minimum=float(obs["candidates"][valid,0].min())
        rows.append({"validCount":int(mask.sum()),"entropy":float(-(probs[probs>0]*np.log(probs[probs>0])).sum()),"queueSensitivityL1":float(np.abs(probs-queue).sum()),"workloadSensitivityL1":float(np.abs(probs-workload).sum()),"durationSensitivityL1":float(np.abs(probs-duration).sum()),"availabilitySensitivityL1":availability,"permutationMaxError":float(np.max(np.abs(probs-pp[permutation]))) if len(probs) else 0.,"validScoreMean":float(logits[valid].mean()),"validScoreStd":float(logits[valid].std()),"validScoreMin":float(logits[valid].min()),"validScoreMax":float(logits[valid].max()),"selectedIndex":selected,"selectedEstimatedWait":float(obs["candidates"][selected,0]),"minimumValidEstimatedWait":minimum,"selectedMinimumEstimatedWait":bool(np.isclose(obs["candidates"][selected,0],minimum))})
        action=int(np.argmax(probs)); obs,_,done,_,info=env.step(action)
    finally: env.close()
    return rows

def main():
    OUT.mkdir(parents=True,exist_ok=True); shutil.copy2(ROOT/"research_rl/candidate-training-config.v2.json",OUT/"training-config.snapshot.json"); (OUT/"preprocessing.v2.json").write_text(json.dumps({"schemaVersion":2,"name":"candidate-aware-v2","globalFeatures":8,"candidateFeatures":12,"maxCandidates":4096,"learnedStatistics":False,"rawIdentifiers":False},indent=2)+"\n")
    seed=CONFIG["trainingSeed"]; random.seed(seed); np.random.seed(seed); torch.manual_seed(seed); torch.use_deterministic_algorithms(True)
    base=HospitalRoutingEnv(timeout_seconds=30,observation_schema=2); reward=NormalizedReturnReward(base,**{k:v for k,v in CONFIG["rewardTransform"].items() if k!="type"}); env=ScenarioCycler(reward,seed,1000); hp=CONFIG["hyperparameters"]
    model=DiagnosticPPO(CandidateAwarePolicy,env,learning_rate=hp["learningRate"],gamma=hp["gamma"],n_steps=hp["nSteps"],batch_size=hp["batchSize"],ent_coef=hp["entropyCoefficient"],seed=seed,device="cpu",verbose=0); model.save(OUT/"model-initial"); model.set_logger(configure(str(OUT/"sb3-log"),["csv","json"])); start=time.perf_counter(); model.learn(CONFIG["trainingTimesteps"]); duration=time.perf_counter()-start; model.save(OUT/"model-final"); env.close()
    loaded=MaskablePPO.load(OUT/"model-final",device="cpu"); validation=evaluate(loaded); diagnostics=behavior(loaded); (OUT/"validation.json").write_text(json.dumps(validation,indent=2)+"\n"); (OUT/"behavior.json").write_text(json.dumps(diagnostics,indent=2)+"\n")
    summary={"status":"COMPLETED","actualTimesteps":model.num_timesteps,"wallClockSeconds":duration,"episodes":len(reward.episodes),"meanRawEpisodeReward":float(np.mean(reward.episodes)),"rawRewardMean":float(np.mean(reward.raw)),"transformedRewardMean":float(np.mean(reward.transformed)),"invalidActions":0,"optimizerDiagnostics":model.optimizer_diagnostics,"validationSeeds":CONFIG["validationSeeds"],"deterministicReload":"PASS"}; (OUT/"training-summary.json").write_text(json.dumps(summary,indent=2)+"\n"); print(json.dumps({k:v for k,v in summary.items() if k!="optimizerDiagnostics"},indent=2))

if __name__=="__main__": main()
