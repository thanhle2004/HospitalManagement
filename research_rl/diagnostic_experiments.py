"""Controlled Phase AI-3B.1 reward and optimizer diagnostics."""
from __future__ import annotations
import json, random, time
from pathlib import Path
import gymnasium as gym
import numpy as np
import torch
from sb3_contrib import MaskablePPO
from train_ppo import ScenarioCycler, evaluate
from hospital_routing_env import HospitalRoutingEnv
from preprocessing import FeatureAwareObservation, save_preprocessing

ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/"research_rl/artifacts/diagnostics-v1"; OUT.mkdir(parents=True,exist_ok=True)
CONFIG=json.loads((ROOT/"research_rl/diagnostics-config.v1.json").read_text()); TRAIN=json.loads((ROOT/"research_rl/training-config.v1.json").read_text())

class RewardTransform(gym.Wrapper):
    def __init__(self,env,spec): super().__init__(env); self.reward_spec=spec; self.count=0; self.mean=0.; self.m2=0.; self.discounted=0.; self.raw=[]; self.scaled=[]; self.episodes=[]; self.current=[]; self.context=[]; self.last_obs=None
    def reset(self,**kwargs): self.discounted=0.; self.current=[]; self.last_obs,info=self.env.reset(**kwargs); return self.last_obs,info
    def step(self,action):
        before=float(self.last_obs[0]*20_000); room_base=1+32*7; queued=sum(float(self.last_obs[room_base+i*8+5]*100) for i in range(128)); obs,reward,terminated,truncated,info=self.env.step(action); self.raw.append(float(reward)); self.current.append(float(reward)); self.context.append({"elapsedMs":float(info["simTimeMs"])-before*1000,"queuedPatients":queued,"reward":float(reward)})
        if self.reward_spec["type"]=="scale": transformed=reward*self.reward_spec["factor"]
        else:
            self.discounted=self.discounted*self.reward_spec["gamma"]+reward; self.count+=1; delta=self.discounted-self.mean; self.mean+=delta/self.count; self.m2+=delta*(self.discounted-self.mean); transformed=reward/np.sqrt(self.m2/max(1,self.count-1)+self.reward_spec["epsilon"])
        self.scaled.append(float(transformed)); self.last_obs=obs
        if terminated: self.episodes.append(self.current)
        return obs,float(transformed),terminated,truncated,info
    def action_masks(self): return self.env.action_masks()
    def stats(self):
        discounted=[]
        for episode in self.episodes:
            running=0.; values=[]
            for reward in reversed(episode): running=reward*.001+TRAIN["hyperparameters"]["gamma"]*running; values.append(running)
            discounted.extend(reversed(values))
        return {"count":self.count,"mean":self.mean,"variance":self.m2/max(1,self.count-1),"raw":summary(self.raw),"transformed":summary(self.scaled),"episodeReturns":summary([sum(e) for e in self.episodes]),"discountedReturnsSeconds":summary(discounted),"rewardByElapsedAndQueue":self.context}

def summary(values):
    a=np.asarray(values,dtype=float); return {"mean":float(a.mean()),"std":float(a.std()),"min":float(a.min()),"q05":float(np.quantile(a,.05)),"median":float(np.median(a)),"q95":float(np.quantile(a,.95)),"max":float(a.max())}

class DiagnosticPPO(MaskablePPO):
    def __init__(self,*args,**kwargs): super().__init__(*args,**kwargs); self.optimizer_diagnostics=[]
    def train(self):
        params={n:p.detach().clone() for n,p in self.policy.named_parameters()}; adv=self.rollout_buffer.advantages.copy().reshape(-1); returns=self.rollout_buffer.returns.copy().reshape(-1); values=self.rollout_buffer.values.copy().reshape(-1)
        clip_calls=[]; original=torch.nn.utils.clip_grad_norm_
        def capture(parameters,max_norm,*args,**kwargs):
            result=original(parameters,max_norm,*args,**kwargs); clip_calls.append(float(result)); return result
        torch.nn.utils.clip_grad_norm_=capture
        try: super().train()
        finally: torch.nn.utils.clip_grad_norm_=original
        groups={"policy":[],"value":[],"shared":[]}
        for name,p in self.policy.named_parameters():
            key="value" if "value" in name else "policy" if ("action" in name or "policy" in name) else "shared"; groups[key].append(float(torch.sum((p.detach()-params[name])**2)))
        grad_groups={k:float(np.sqrt(sum(float(torch.sum(p.grad.detach()**2)) for n,p in self.policy.named_parameters() if p.grad is not None and ((k=="value" and "value" in n) or (k=="policy" and ("action" in n or "policy" in n)) or (k=="shared" and "value" not in n and "action" not in n and "policy" not in n))))) for k in groups}
        self.optimizer_diagnostics.append({"advantagesRaw":summary(adv),"advantagesNormalized":summary((adv-adv.mean())/(adv.std()+1e-8)),"returns":summary(returns),"valuePredictions":summary(values),"valueErrors":summary(returns-values),"parameterDeltaNorm":{k:float(np.sqrt(sum(v))) for k,v in groups.items()},"finalMinibatchGradientNorm":grad_groups,"preClipGradientNorm":summary(clip_calls),"gradientClipFrequency":sum(x>self.max_grad_norm for x in clip_calls)/len(clip_calls),"ppoMetrics":{k:float(v) for k,v in self.logger.name_to_value.items() if k.startswith('train/') and isinstance(v,(int,float,np.number))}})

def train_one(name,spec):
    seed=CONFIG["trainingSeed"]; random.seed(seed); np.random.seed(seed); torch.manual_seed(seed); torch.use_deterministic_algorithms(True)
    base=HospitalRoutingEnv(timeout_seconds=30); wrapped=RewardTransform(FeatureAwareObservation(base),spec); env=ScenarioCycler(wrapped,seed,1000); hp=TRAIN["hyperparameters"]
    model=DiagnosticPPO("MlpPolicy",env,learning_rate=hp["learningRate"],gamma=hp["gamma"],n_steps=hp["nSteps"],batch_size=hp["batchSize"],ent_coef=hp["entropyCoefficient"],seed=seed,device="cpu",verbose=0)
    start=time.perf_counter(); model.learn(CONFIG["timestepsPerAblation"]); duration=time.perf_counter()-start; directory=OUT/name; directory.mkdir(exist_ok=True); model.save(directory/"model-final"); save_preprocessing(directory/"preprocessing.v1.json"); env.close()
    validation_path=directory/"validation.json"
    if validation_path.exists(): validation=json.loads(validation_path.read_text())
    else:
        loaded=MaskablePPO.load(directory/"model-final",device="cpu"); validation=evaluate(loaded,directory/"preprocessing.v1.json",CONFIG["validationSeeds"]); validation_path.write_text(json.dumps(validation,indent=2)+"\n")
    report={"name":name,"spec":spec,"timesteps":model.num_timesteps,"durationSeconds":duration,"reward":wrapped.stats(),"optimizer":model.optimizer_diagnostics,"validation":validation}; (directory/"report.json").write_text(json.dumps(report,indent=2)+"\n"); return report

if __name__=="__main__":
    reports=[train_one(name,spec) for name,spec in CONFIG["ablations"].items()]
    (OUT/"combined.json").write_text(json.dumps(reports,indent=2)+"\n"); print(json.dumps([{"name":r["name"],"timesteps":r["timesteps"],"durationSeconds":r["durationSeconds"],"reward":r["reward"],"lastOptimizer":r["optimizer"][-1]} for r in reports],indent=2))
