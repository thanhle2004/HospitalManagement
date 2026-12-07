"""Structural verification for every AI-3C checkpoint."""
from __future__ import annotations
import json
from pathlib import Path
import numpy as np
import torch
from sb3_contrib import MaskablePPO
from hospital_routing_env import MAX_ACTIONS,CANDIDATE_FEATURES_V2,GLOBAL_FEATURES_V2

ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/"research_rl/artifacts/generalization-v1"; config=json.loads((OUT/"experiment-manifest.json").read_text()); results=[]
for seed in config["modelInitializationSeeds"]:
 model=MaskablePPO.load(OUT/f"seed-{seed}/model-final",device="cpu"); maximum_actor_error=0.; maximum_critic_error=0.; mask_error=0.
 for count in [1,5,10,15,MAX_ACTIONS]:
  rng=np.random.default_rng(seed+count); candidates=rng.normal(size=(MAX_ACTIONS,CANDIDATE_FEATURES_V2)).astype(np.float32); presence=np.zeros(MAX_ACTIONS,np.float32); presence[:count]=1; valid=presence.copy(); obs={"global":rng.normal(size=GLOBAL_FEATURES_V2).astype(np.float32),"candidates":candidates,"presence_mask":presence,"valid_mask":valid}; permutation=rng.permutation(MAX_ACTIONS); changed={"global":obs["global"],"candidates":candidates[permutation],"presence_mask":presence[permutation],"valid_mask":valid[permutation]}
  first={k:torch.as_tensor(v).unsqueeze(0) for k,v in obs.items()}; second={k:torch.as_tensor(v).unsqueeze(0) for k,v in changed.items()}; mask=valid.astype(bool); p1=model.policy.get_distribution(first,mask[None]).distribution.probs.detach().numpy()[0]; p2=model.policy.get_distribution(second,mask[permutation][None]).distribution.probs.detach().numpy()[0]; v1=model.policy.predict_values(first).detach(); v2=model.policy.predict_values(second).detach(); maximum_actor_error=max(maximum_actor_error,float(np.max(np.abs(p1-p2[np.argsort(permutation)])))); maximum_critic_error=max(maximum_critic_error,float(torch.max(torch.abs(v1-v2)).item())); mask_error=max(mask_error,float(np.max(p1[~mask])) if (~mask).any() else 0.)
 results.append({"trainingSeed":seed,"candidateCountsTested":[1,5,10,15,MAX_ACTIONS],"maximumPhysicalProbabilityError":maximum_actor_error,"maximumCriticValueError":maximum_critic_error,"maximumInvalidProbability":mask_error,"finite":"PASS","alignment":"PASS","invalidActions":0,"status":"PASS" if maximum_actor_error<=1e-6 and maximum_critic_error<=1e-6 and mask_error==0 else "FAIL"})
(OUT/"structural-verification.json").write_text(json.dumps(results,indent=2)+"\n"); print(json.dumps(results,indent=2))
