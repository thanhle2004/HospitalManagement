"""Allowlisted, frozen inference only. No imports from training entry points."""
from __future__ import annotations
import hashlib
import json
from pathlib import Path
import sys
import time
import os
import threading

def watch_parent():
    """Stop even if Windows kills the Node parent before its PID message is received."""
    parent_arg = next((arg for arg in sys.argv if arg.startswith('--parent-pid=')), None)
    if not parent_arg: return
    import psutil
    parent = psutil.Process(int(parent_arg.split('=', 1)[1]))
    created = parent.create_time()
    def watch():
        while True:
            time.sleep(.5)
            try:
                if not parent.is_running() or parent.create_time() != created: os._exit(1)
            except psutil.Error: os._exit(1)
    threading.Thread(target=watch, daemon=True).start()

ROOT = Path(__file__).resolve().parent
MODELS = {
    'INITIAL_PPO': ('artifacts/smoke-v1/model-final.zip', 1),
    'CANDIDATE_PPO': ('artifacts/candidate-v2/model-final.zip', 2),
    'CANDIDATE_VALUE': ('artifacts/counterfactual-learning-v1/candidate-value-model.pt', 2),
}

def load(policy):
    import numpy as np
    import torch
    path, schema = MODELS[policy]
    checkpoint = ROOT / path
    if not checkpoint.is_file(): raise FileNotFoundError(f'Missing Checkpoint: {path}')
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    if policy != 'CANDIDATE_VALUE':
        from sb3_contrib import MaskablePPO
        if schema == 2:
            import candidate_policy  # checkpoint class resolution; no training side effects
        model = MaskablePPO.load(checkpoint, device='cpu')
        expected_policy = 'CandidateAwarePolicy' if schema == 2 else 'MaskableActorCriticPolicy'
        if type(model.policy).__name__ != expected_policy: raise ValueError('Incompatible Schema: policy architecture')
        model.policy.set_training_mode(False)
        for p in model.policy.parameters(): p.requires_grad_(False)
        if model.action_space.n != 4096: raise ValueError('Incompatible Schema: action space')
        if schema == 1 and model.observation_space.shape != (1249,): raise ValueError('Incompatible Schema: observation v1')
        if schema == 2:
            expected = {'global': (8,), 'candidates': (4096, 12), 'presence_mask': (4096,), 'valid_mask': (4096,)}
            if {k: v.shape for k, v in model.observation_space.spaces.items()} != expected: raise ValueError('Incompatible Schema: observation v2')
        manifest = json.loads((checkpoint.parent / f'preprocessing.v{schema}.json').read_text())
        if manifest['schemaVersion'] != schema or manifest['learnedStatistics']: raise ValueError('Incompatible Schema: normalization')
        if schema == 1:
            from preprocessing import preprocess_v1
            if (manifest['timeScaleSeconds'], manifest['expectedDurationScaleSeconds'], manifest['workloadScaleSeconds'], manifest['queueScale']) != (20000, 900, 90000, 100): raise ValueError('Incompatible Schema: normalization scales')
        elif (manifest['globalFeatures'], manifest['candidateFeatures'], manifest['maxCandidates'], manifest['rawIdentifiers']) != (8,12,4096,False): raise ValueError('Incompatible Schema: candidate normalization manifest')
        def predict(request):
            predict.diagnostics = {'kind': 'ppo', 'modelEvaluated': True, 'explicitFallback': False}
            mask = validate_mask(request)
            if schema == 1:
                raw = np.asarray(request['observation'], dtype=np.float32)
                if raw.shape != (1249,) or not np.isfinite(raw).all(): raise ValueError('Incompatible Schema: observation v1')
                obs = preprocess_v1(raw)
            else: obs = decode(request, mask)
            action, _ = model.predict(obs, action_masks=mask, deterministic=True)
            return int(action)
    else:
        from torch import nn
        class CandidateValueModel(nn.Module):
            def __init__(self):
                super().__init__()
                self.global_encoder = nn.Sequential(nn.Linear(8,16),nn.Tanh())
                self.candidate_encoder = nn.Sequential(nn.Linear(12,16),nn.Tanh())
                self.scorer = nn.Sequential(nn.Linear(64,32),nn.Tanh(),nn.Linear(32,1))
            def forward(self,x):
                return self.scorer(torch.cat((self.global_encoder(x[:,:8]),self.candidate_encoder(x[:,8:20]),self.candidate_encoder(x[:,20:32]),self.candidate_encoder(x[:,32:44])),1)).squeeze(1)
        saved = torch.load(checkpoint, map_location='cpu', weights_only=True)
        manifest = json.loads((checkpoint.parent / 'feature-schema.json').read_text())
        if manifest['source'] != 'CandidateObservationV2' or manifest['totalWidth'] != 44 or manifest['futureFeatures']: raise ValueError('Incompatible Schema: value feature manifest')
        if saved['architecture'] != 'CandidateValueModelV1' or saved['inputSchema'] != '8 global + 12 alternative + 12 SYSTEM + 12 valid-set mean': raise ValueError('Incompatible Schema: candidate value')
        model = CandidateValueModel(); model.load_state_dict(saved['stateDict'], strict=True); model.eval()
        for p in model.parameters(): p.requires_grad_(False)
        threshold = float(saved['selectedThresholdMs'])
        if not np.isfinite(threshold) or threshold < 0: raise ValueError('Incompatible threshold')
        def predict(request):
            mask = validate_mask(request); obs = decode(request, mask)
            valid = np.flatnonzero(mask); system = request['systemIndex']
            if system not in valid: raise ValueError('Invalid SYSTEM candidate mapping')
            alternatives = valid[valid != system]
            predict.diagnostics = {'kind': 'candidateValue', 'modelEvaluated': False, 'alternativeProposed': False, 'acceptedAlternative': False, 'conservativeRejection': False, 'explicitFallback': True, 'reason': 'NO_ALTERNATIVE', 'thresholdMs': threshold, 'candidateScores': []}
            if not len(alternatives): return int(system)
            mean = obs['candidates'][valid].mean(0)
            batch = np.asarray([np.r_[obs['global'], obs['candidates'][i], obs['candidates'][system], mean] for i in alternatives], dtype=np.float32)
            with torch.inference_mode(): scores = model(torch.from_numpy(batch)).numpy()
            if not np.isfinite(scores).all(): raise ValueError('Nonfinite model output')
            best = int(np.argmin(scores))
            accepted = bool(scores[best]*1000 < -threshold)
            predict.diagnostics = {'kind': 'candidateValue', 'modelEvaluated': True, 'alternativeProposed': True, 'proposedIndex': int(alternatives[best]), 'acceptedAlternative': accepted, 'conservativeRejection': not accepted, 'explicitFallback': not accepted, 'reason': 'ACCEPTED_ALTERNATIVE' if accepted else 'CONSERVATIVE_THRESHOLD', 'thresholdMs': threshold, 'scoreMeaning': 'Learned counterfactual episode mean physical waiting delta versus SYSTEM (seconds), not selected patient queue wait', 'candidateScores': [{'index': int(i), 'valueSeconds': float(score)} for i, score in zip(alternatives, scores)]}
            return int(alternatives[best]) if accepted else int(system)
    target = model.policy if policy != 'CANDIDATE_VALUE' else model
    def parameter_hash():
        digest = hashlib.sha256()
        for name, tensor in target.state_dict().items():
            digest.update(name.encode()); digest.update(str(tensor.dtype).encode()); digest.update(tensor.detach().cpu().contiguous().numpy().tobytes())
        return digest.hexdigest()
    initial_parameters = parameter_hash()
    predict.parameter_hash = parameter_hash
    return predict, {'checkpointId': path, 'checkpointHash': hashlib.sha256(checkpoint.read_bytes()).hexdigest(), 'parameterHash': initial_parameters, 'parametersFrozen': all(not p.requires_grad for p in target.parameters()), 'schemaVersion': schema, 'architecture': type(model.policy).__name__ if policy != 'CANDIDATE_VALUE' else 'CandidateValueModelV1', 'trainingSteps': int(model.num_timesteps) if policy != 'CANDIDATE_VALUE' else None}

def validate_mask(request):
    import numpy as np
    values = np.asarray(request['mask'])
    if values.ndim != 1 or not 1 <= len(values) <= 4096 or not np.isin(values, [0, 1]).all() or not values.any(): raise ValueError('Invalid action mask')
    return np.pad(values.astype(bool), (0,4096-len(values)))

def decode(request, mask):
    import numpy as np
    value = request['candidateObservation']
    count = len(request['mask'])
    if value['schemaVersion'] != 2: raise ValueError('Incompatible Schema: version')
    candidates = np.asarray(value['candidates'], dtype=np.float32)
    glob = np.asarray(value['global'], dtype=np.float32)
    if candidates.shape != (count,12) or glob.shape != (8,) or not np.isfinite(candidates).all() or not np.isfinite(glob).all(): raise ValueError('Incompatible Schema: features')
    if value['validMask'] != request['mask'] or value['presenceMask'] != [1]*count: raise ValueError('Candidate mask identity mismatch')
    return {'global': glob, 'candidates': np.pad(candidates, ((0,4096-count),(0,0))), 'presence_mask': np.r_[np.ones(count,dtype=np.float32),np.zeros(4096-count,dtype=np.float32)], 'valid_mask': mask.astype(np.float32)}

def probe(predict):
    # Singleton and sparse masks catch wrong output mappings and nondeterministic inference.
    for mask in ([0,1,0], [1,0,1]):
        request = {'mask': mask, 'systemIndex': mask.index(1), 'observation': [0.0]*1249, 'candidateObservation': {'schemaVersion':2, 'global':[0.0]*8, 'candidates':[[0.0]*11+[float(m)] for m in mask], 'presenceMask':[1]*len(mask), 'validMask':mask}}
        first, second = predict(request), predict(request)
        if first != second or first >= len(mask) or not mask[first]: raise ValueError('Failed Validation: deterministic action/masking probe')

def main():
    try:
        watch_parent()
        policy = sys.argv[1]; predict, metadata = load(policy); probe(predict)
        print(json.dumps({'ready':True, **metadata}), flush=True)
        if '--probe' in sys.argv: return
        for line in sys.stdin:
            try:
                request = json.loads(line)
                if request.get('command') == 'verifyParameters':
                    current = predict.parameter_hash()
                    if current != metadata['parameterHash']: raise ValueError('Frozen model parameters changed')
                    print(json.dumps({'parametersUnchanged':True,'parameterHash':current}), flush=True); continue
                started = time.perf_counter(); action = predict(request)
                if action < 0 or action >= len(request['mask']) or request['mask'][action] != 1: raise ValueError('Invalid model action; run failed, no substitution')
                latency_ms = (time.perf_counter()-started)*1000
                diagnostics = getattr(predict, 'diagnostics', None) if request.get('diagnostics') else None
                print(json.dumps({'action':action, 'latencyMs':latency_ms, 'diagnostics':diagnostics}), flush=True)
            except Exception as error:
                print(json.dumps({'error':str(error)}), flush=True); return
    except Exception as error:
        print(json.dumps({'ready':False,'error':f'{type(error).__name__}: {error}'}), flush=True)
        sys.exit(1)

if __name__ == '__main__': main()
