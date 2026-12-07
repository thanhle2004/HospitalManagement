from __future__ import annotations
import numpy as np
import torch
from sb3_contrib import MaskablePPO
from candidate_policy import CandidateAwarePolicy
from hospital_routing_env import CANDIDATE_FEATURES_V2, GLOBAL_FEATURES_V2, MAX_ACTIONS, HospitalRoutingEnv, MaskedDiscrete
import gymnasium as gym
from stable_baselines3.common.env_checker import check_env

def observation(count=4):
    candidates=np.zeros((MAX_ACTIONS,CANDIDATE_FEATURES_V2),dtype=np.float32); candidates[:count]=np.arange(count*CANDIDATE_FEATURES_V2,dtype=np.float32).reshape(count,-1)/100
    presence=np.zeros(MAX_ACTIONS,dtype=np.float32); presence[:count]=1
    valid=presence.copy()
    return {"global":np.arange(GLOBAL_FEATURES_V2,dtype=np.float32)/10,"candidates":candidates,"presence_mask":presence,"valid_mask":valid}

def model():
    space=gym.spaces.Dict({"global":gym.spaces.Box(-np.inf,np.inf,(GLOBAL_FEATURES_V2,),np.float32),"candidates":gym.spaces.Box(-np.inf,np.inf,(MAX_ACTIONS,CANDIDATE_FEATURES_V2),np.float32),"presence_mask":gym.spaces.Box(0,1,(MAX_ACTIONS,),np.float32),"valid_mask":gym.spaces.Box(0,1,(MAX_ACTIONS,),np.float32)})
    class Stub(gym.Env):
        observation_space=space; action_space=MaskedDiscrete(MAX_ACTIONS)
        def reset(self,*,seed=None,options=None): return observation(),{}
        def step(self,action): return observation(),0.,False,False,{}
        def action_masks(self): return observation()["valid_mask"].astype(bool)
    return MaskablePPO(CandidateAwarePolicy,Stub(),n_steps=8,batch_size=4,seed=7,device="cpu")

def probabilities(instance,obs,mask):
    tensor,_=instance.policy.obs_to_tensor(obs)
    return instance.policy.get_distribution(tensor,mask[None]).distribution.probs.detach().cpu().numpy()[0]

def test_mask_alignment_single_and_multiple_valid_actions():
    instance=model(); obs=observation(); mask=obs["valid_mask"].astype(bool); mask[1:]=False; probs=probabilities(instance,obs,mask)
    assert probs[0]==1 and np.all(probs[1:]==0)
    mask[:4]=True; probs=probabilities(instance,obs,mask); assert np.isclose(probs.sum(),1); assert np.isfinite(probs).all()

def test_physical_probabilities_are_permutation_equivariant_and_value_invariant():
    instance=model(); obs=observation(); mask=obs["valid_mask"].astype(bool); original=probabilities(instance,obs,mask)
    permutation=np.arange(MAX_ACTIONS)[::-1]; perm={"global":obs["global"],"candidates":obs["candidates"][permutation],"presence_mask":obs["presence_mask"][permutation],"valid_mask":obs["valid_mask"][permutation]}; changed=probabilities(instance,perm,mask[permutation])
    assert np.allclose(original,changed[permutation],atol=1e-7)
    first,_=instance.policy.obs_to_tensor(obs); second,_=instance.policy.obs_to_tensor(perm)
    assert torch.allclose(instance.policy.predict_values(first),instance.policy.predict_values(second),atol=1e-7)

def test_gradients_maximum_candidates_and_save_reload(tmp_path):
    instance=model(); obs=observation(MAX_ACTIONS); mask=obs["valid_mask"].astype(bool); tensor,_=instance.policy.obs_to_tensor(obs); logits=instance.policy.candidate_logits(tensor); assert logits.shape==(1,MAX_ACTIONS); logits.sum().backward(); assert any(p.grad is not None and torch.isfinite(p.grad).all() for p in instance.policy.candidate_scorer.parameters())
    action,_=instance.predict(obs,deterministic=True,action_masks=mask); path=tmp_path/"candidate"; instance.save(path); loaded=MaskablePPO.load(path,device="cpu"); replay,_=loaded.predict(obs,deterministic=True,action_masks=mask); assert int(action)==int(replay)

def test_live_v2_environment_passes_gymnasium_check():
    env=HospitalRoutingEnv({"patientCount":2,"workflow":"INDEPENDENT","processingProfile":"HOMOGENEOUS"},observation_schema=2)
    try:
        check_env(env, warn=True, skip_render_check=True)
        obs,info=env.reset(seed=32000001); assert env.observation_space.contains(obs); assert np.array_equal(obs["valid_mask"].astype(bool),env.action_masks()); assert info["candidateObservationSchemaVersion"]==2
    finally: env.close()
