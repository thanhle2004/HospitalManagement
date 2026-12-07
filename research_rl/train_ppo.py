"""Reproducible Phase AI-3B MaskablePPO smoke training and validation."""
from __future__ import annotations
import argparse, csv, json, random, shutil, time
from pathlib import Path
import gymnasium as gym
import numpy as np
import torch
from sb3_contrib import MaskablePPO
from stable_baselines3.common.callbacks import BaseCallback
from stable_baselines3.common.logger import configure
from hospital_routing_env import HospitalRoutingEnv
from preprocessing import FeatureAwareObservation, save_preprocessing

SCENARIOS = [(p, w) for p in ["HOMOGENEOUS", "HETEROGENEOUS"] for w in ["INDEPENDENT", "SEQUENTIAL", "PARTIAL"]]

class ScenarioCycler(gym.Wrapper):
    def __init__(self, env, seed_start: int, seed_count: int): super().__init__(env); self.seed_start=seed_start; self.seed_count=seed_count; self.episode_index=0
    def reset(self, **kwargs):
        profile, workflow = SCENARIOS[self.episode_index % len(SCENARIOS)]; seed = self.seed_start + (self.episode_index % self.seed_count)
        self.unwrapped.config = {"patientCount": 100, "workflow": workflow, "processingProfile": profile}; self.episode_index += 1
        return self.env.reset(seed=seed)
    def action_masks(self): return self.env.action_masks()

class Diagnostics(BaseCallback):
    def __init__(self): super().__init__(); self.episodes=0; self.completions=0; self.invalid_actions=0; self.episode_rewards=[]; self.current_reward=0.0; self.rollouts=[]
    def _on_step(self):
        self.current_reward += float(self.locals["rewards"][0])
        if bool(self.locals["dones"][0]): self.episodes += 1; self.completions += 1; self.episode_rewards.append(self.current_reward); self.current_reward=0.0
        return True
    def _on_rollout_end(self): self.rollouts.append({key: float(value) for key, value in self.logger.name_to_value.items() if isinstance(value, (int, float, np.number))})

def metric_row(result, reward, invalid):
    m=result["metrics"]; return {"averageWaitingTimeMs":m["averageWaitingTimeMs"],"p95WaitingTimeMs":m["p95WaitingTimeMs"],"averageLengthOfStayMs":m["averageLengthOfStayMs"],"throughputPerSimHour":m["throughputPerSimHour"],"averageRoomUtilizationPct":m["averageRoomUtilizationPct"],"completedPatientCount":m["completedPatientCount"],"episodeReward":reward,"invalidActions":invalid}

def evaluate(model, preprocessing, seeds):
    rows=[]
    for profile, workflow in SCENARIOS:
        for seed in seeds:
            for policy in ["PPO", "RANDOM_VALID", "SYSTEM"]:
                base=HospitalRoutingEnv({"patientCount":100,"workflow":workflow,"processingProfile":profile}, timeout_seconds=30); env=FeatureAwareObservation(base) if policy=="PPO" else base
                try:
                    obs,_=env.reset(seed=seed); total=0.0; done=False; invalid=0; actions=[]
                    while not done:
                        if policy=="PPO": action,_=model.predict(obs, deterministic=True, action_masks=env.action_masks()); actions.append(int(action)); obs,reward,done,_,info=env.step(int(action))
                        else: obs,reward,done,_,info=base.policy_step(policy)
                        total += reward
                    rows.append({"profile":profile,"workflow":workflow,"seed":seed,"policy":policy,**metric_row(info["episodeResult"],total,invalid),"actions":actions})
                finally: env.close()
    return rows

def main():
    parser=argparse.ArgumentParser(); parser.add_argument("--output",type=Path,default=Path("research_rl/artifacts/smoke-v1")); args=parser.parse_args(); root=Path(__file__).resolve().parents[1]
    config=json.loads((root/"research_rl/training-config.v1.json").read_text()); train=config["seeds"]["training"]; val=config["seeds"]["validation"]; frozen=config["seeds"]["frozenFinalEvaluation"]
    ranges=[set(range(x["start"],x["start"]+x["count"])) for x in [train,val,frozen]]
    if not (ranges[0].isdisjoint(ranges[1]) and ranges[0].isdisjoint(ranges[2]) and ranges[1].isdisjoint(ranges[2])): raise RuntimeError("Seed ranges overlap")
    seed=train["start"]; random.seed(seed); np.random.seed(seed); torch.manual_seed(seed); torch.use_deterministic_algorithms(True)
    output=(root/args.output).resolve() if not args.output.is_absolute() else args.output; output.mkdir(parents=True,exist_ok=True); save_preprocessing(output/"preprocessing.v1.json"); shutil.copy2(root/"research_rl/training-config.v1.json",output/"training-config.snapshot.json")
    env=ScenarioCycler(FeatureAwareObservation(HospitalRoutingEnv(timeout_seconds=30)),train["start"],train["count"]); diag=Diagnostics()
    hp=config["hyperparameters"]; model=MaskablePPO("MlpPolicy",env,learning_rate=hp["learningRate"],gamma=hp["gamma"],n_steps=hp["nSteps"],batch_size=hp["batchSize"],ent_coef=hp["entropyCoefficient"],seed=seed,device="cpu",verbose=0)
    model.save(output/"model-initial"); model.set_logger(configure(str(output/"sb3-log"),["csv","json"])); started=time.perf_counter(); model.learn(total_timesteps=config["smokeTrainingTimesteps"],callback=diag,progress_bar=False); duration=time.perf_counter()-started; model.save(output/"model-final"); env.close()
    reloaded=MaskablePPO.load(output/"model-final",device="cpu"); validation_seeds=list(range(val["start"],val["start"]+3)); rows=evaluate(reloaded,output/"preprocessing.v1.json",validation_seeds)
    replay1=[r for r in rows if r["policy"]=="PPO" and r["seed"]==validation_seeds[0]]; replay2=evaluate(reloaded,output/"preprocessing.v1.json",[validation_seeds[0]]); replay2=[r for r in replay2 if r["policy"]=="PPO"]
    if replay1 != replay2: raise RuntimeError("Reloaded deterministic inference replay diverged")
    (output/"validation.json").write_text(json.dumps(rows,indent=2)+"\n");
    versions={name:__import__(name).__version__ for name in ["gymnasium","numpy","torch","stable_baselines3","sb3_contrib"]}
    summary={"status":"COMPLETED","actualTimesteps":model.num_timesteps,"wallClockSeconds":duration,"episodes":diag.episodes,"episodeCompletions":diag.completions,"meanEpisodeReward":float(np.mean(diag.episode_rewards)),"invalidActions":diag.invalid_actions,"rolloutDiagnostics":diag.rollouts,"validationSeeds":validation_seeds,"deterministicReplay":"PASS","versions":versions}
    (output/"training-summary.json").write_text(json.dumps(summary,indent=2)+"\n"); print(json.dumps(summary,indent=2))
if __name__=="__main__": main()
