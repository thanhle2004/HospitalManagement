"""Research-only Phase AI-3D.2 reproducibility and checkpoint instrumentation."""
from __future__ import annotations

import hashlib
import json
import math
import os
import pickle
import random
import subprocess
import time
from pathlib import Path
from typing import Any, Callable

import gymnasium as gym
import numpy as np
import torch
from sb3_contrib import MaskablePPO

from candidate_policy import CandidateAwarePolicy
from diagnostic_experiments import DiagnosticPPO
from hospital_routing_env import HospitalRoutingEnv
from train_ppo import SCENARIOS

ROOT = Path(__file__).resolve().parents[1]
CONFIG_PATH = ROOT / "research_rl/stabilization-config.v1.json"
CONFIG = json.loads(CONFIG_PATH.read_text())
OUT = ROOT / CONFIG["artifactDirectory"]


def distribution_summary(values: list[float]) -> dict[str, float | int | None]:
    if not values:
        return {"count": 0, "mean": None, "std": None, "min": None, "q05": None, "median": None, "q95": None, "max": None}
    array = np.asarray(values, dtype=np.float64)
    return {
        "count": int(array.size), "mean": float(array.mean()), "std": float(array.std()),
        "min": float(array.min()), "q05": float(np.quantile(array, .05)),
        "median": float(np.median(array)), "q95": float(np.quantile(array, .95)), "max": float(array.max()),
    }


class InstrumentedReturnNormalizer(gym.Wrapper):
    """The existing A3 transform with read-only telemetry and serializable state."""

    def __init__(self, env: gym.Env, gamma: float = .99, epsilon: float = 1e-8):
        super().__init__(env)
        self.gamma, self.epsilon = gamma, epsilon
        self.discounted = 0.0
        self.count = 0
        self.mean = 0.0
        self.m2 = 0.0
        self.raw: list[float] = []
        self.normalized: list[float] = []
        self.discounted_returns: list[float] = []
        self.episodes: list[float] = []
        self.current: list[float] = []

    def reset(self, **kwargs):
        self.discounted, self.current = 0.0, []
        return self.env.reset(**kwargs)

    def step(self, action):
        obs, reward, terminated, truncated, info = self.env.step(action)
        value = float(reward)
        self.raw.append(value)
        self.current.append(value)
        self.discounted = self.discounted * self.gamma + value
        self.discounted_returns.append(self.discounted)
        self.count += 1
        delta = self.discounted - self.mean
        self.mean += delta / self.count
        self.m2 += delta * (self.discounted - self.mean)
        variance = self.m2 / max(1, self.count - 1)
        transformed = value / math.sqrt(variance + self.epsilon)
        self.normalized.append(transformed)
        if terminated:
            self.episodes.append(float(sum(self.current)))
        return obs, float(transformed), terminated, truncated, info

    def action_masks(self):
        return self.env.action_masks()

    def state_dict(self) -> dict[str, Any]:
        return {
            "schemaVersion": 1, "implementation": "A3 online discounted-return variance scaling",
            "gamma": self.gamma, "epsilon": self.epsilon, "count": self.count,
            "mean": self.mean, "m2": self.m2, "discounted": self.discounted,
            "currentEpisodeRawRewards": list(self.current), "clipping": None,
        }

    def load_state_dict(self, state: dict[str, Any]) -> None:
        for key in ("gamma", "epsilon", "count", "mean", "m2", "discounted"):
            setattr(self, key, state[key])
        self.current = list(state["currentEpisodeRawRewards"])

    def statistics(self) -> dict[str, Any]:
        variance = self.m2 / max(1, self.count - 1)
        return {
            **self.state_dict(), "variance": variance,
            "rawRewards": distribution_summary(self.raw),
            "normalizedRewards": distribution_summary(self.normalized),
            "onlineDiscountedReturns": distribution_summary(self.discounted_returns),
            "episodeRawReturns": distribution_summary(self.episodes),
            "numericallyFinite": bool(np.isfinite([self.mean, self.m2, variance, self.discounted]).all() and np.isfinite(self.normalized).all()),
        }


class ExplicitScenarioCycle(gym.Wrapper):
    def __init__(self, env: gym.Env, start: int, count: int):
        super().__init__(env)
        self.start, self.count, self.index = start, count, 0
        self.trace: list[dict[str, Any]] = []

    def reset(self, **kwargs):
        profile, workflow = SCENARIOS[self.index % len(SCENARIOS)]
        seed = self.start + (self.index % self.count)
        self.unwrapped.config = {"patientCount": CONFIG["patientCount"], "workflow": workflow, "processingProfile": profile}
        self.trace.append({"episode": self.index, "seed": seed, "profile": profile, "workflow": workflow})
        self.index += 1
        return self.env.reset(seed=seed)

    def action_masks(self):
        return self.env.action_masks()


def rng_state() -> dict[str, Any]:
    return {
        "python": random.getstate(), "numpy": np.random.get_state(), "torchCpu": torch.get_rng_state(),
        "torchCuda": torch.cuda.get_rng_state_all() if torch.cuda.is_available() else None,
    }


def restore_rng(state: dict[str, Any]) -> None:
    random.setstate(state["python"])
    np.random.set_state(state["numpy"])
    torch.set_rng_state(state["torchCpu"])
    if state["torchCuda"] is not None:
        torch.cuda.set_rng_state_all(state["torchCuda"])


def rng_digest(state: dict[str, Any]) -> str:
    digest = hashlib.sha256()
    digest.update(repr(state["python"]).encode())
    numpy_state = state["numpy"]
    digest.update(str(numpy_state[0]).encode())
    digest.update(np.asarray(numpy_state[1]).tobytes())
    digest.update(repr(numpy_state[2:]).encode())
    digest.update(state["torchCpu"].detach().cpu().numpy().tobytes())
    for cuda_state in state["torchCuda"] or []:
        digest.update(cuda_state.detach().cpu().numpy().tobytes())
    return digest.hexdigest()


def policy_hash(model: MaskablePPO) -> str:
    digest = hashlib.sha256()
    for name, value in sorted(model.policy.state_dict().items()):
        digest.update(name.encode())
        digest.update(value.detach().cpu().numpy().tobytes())
    return digest.hexdigest()


def atomic_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(value, indent=2) + "\n")
    os.replace(temporary, path)


def atomic_pickle(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_bytes(pickle.dumps(value, protocol=5))
    os.replace(temporary, path)


def atomic_model_save(model: MaskablePPO, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.stem + ".tmp.zip")
    hook = getattr(model, "checkpoint_hook", None)
    if hasattr(model, "checkpoint_hook"):
        model.checkpoint_hook = None
    try:
        model.save(temporary)
    finally:
        if hasattr(model, "checkpoint_hook"):
            model.checkpoint_hook = hook
    os.replace(temporary, path)


def git_revision() -> dict[str, Any]:
    try:
        revision = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
        dirty = bool(subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip())
        return {"commit": revision, "dirty": dirty}
    except (OSError, subprocess.CalledProcessError):
        return {"commit": None, "dirty": None}


class InstrumentedPPO(DiagnosticPPO):
    checkpoint_hook: Callable[["InstrumentedPPO"], None] | None = None

    def train(self):
        super().train()
        if self.checkpoint_hook is not None:
            self.checkpoint_hook(self)


def build_model(seed_spec: dict[str, Any], learning_rate: float, entropy: float, instrumented: bool,
                checkpoint_hook: Callable[[InstrumentedPPO], None] | None = None):
    base = HospitalRoutingEnv(timeout_seconds=30, observation_schema=2)
    normalizer = InstrumentedReturnNormalizer(base, gamma=CONFIG["control"]["gamma"], epsilon=1e-8)
    schedule = CONFIG["scenario_seed_schedule"]
    env = ExplicitScenarioCycle(normalizer, schedule["start"], schedule["count"])
    cls = InstrumentedPPO if instrumented else DiagnosticPPO
    model = cls(
        CandidateAwarePolicy, env, learning_rate=learning_rate, gamma=CONFIG["control"]["gamma"],
        n_steps=CONFIG["control"]["nSteps"], batch_size=CONFIG["control"]["batchSize"],
        ent_coef=entropy, seed=seed_spec["initialization_seed"], device="cpu", verbose=0,
    )
    # SB3's constructor uses the initialization seed globally. Separate the two
    # supported post-initialization streams before the first rollout/update.
    random.seed(seed_spec["learner_sampling_seed"])
    torch.manual_seed(seed_spec["learner_sampling_seed"])
    np.random.seed(seed_spec["minibatch_seed"])
    if instrumented:
        model.checkpoint_hook = checkpoint_hook
    return model, env, normalizer


class CheckpointWriter:
    def __init__(self, directory: Path, normalizer: InstrumentedReturnNormalizer, seed_spec: dict[str, Any], run_config: dict[str, Any]):
        self.directory, self.normalizer, self.seed_spec, self.run_config = directory, normalizer, seed_spec, run_config
        self.rollout = 0
        self.revision = git_revision()

    def __call__(self, model: InstrumentedPPO) -> None:
        self.rollout += 1
        checkpoint = self.directory / "checkpoints" / f"rollout-{self.rollout:03d}-step-{model.num_timesteps:06d}"
        before = rng_state()
        checkpoint.mkdir(parents=True, exist_ok=False)
        atomic_model_save(model, checkpoint / "model-resumable.zip")
        inference_tmp = checkpoint / "policy-inference.pt.tmp"
        torch.save(model.policy.state_dict(), inference_tmp)
        os.replace(inference_tmp, checkpoint / "policy-inference.pt")
        atomic_json(checkpoint / "normalization-state.json", self.normalizer.state_dict())
        atomic_json(checkpoint / "normalization-statistics.json", self.normalizer.statistics())
        atomic_pickle(checkpoint / "rng-state.pkl", before)
        atomic_json(checkpoint / "metadata.json", {
            "schemaVersion": 1, "trainingTimestep": model.num_timesteps, "trainingRollout": self.rollout,
            "nUpdates": model._n_updates, "rngDigest": rng_digest(before), "seedConfiguration": self.seed_spec,
            "runConfiguration": self.run_config, "codeRevision": self.revision,
            "resumability": "SB3 model includes optimizer state; exact trajectory resume is not claimed until separately tested.",
        })
        restore_rng(before)
        after = rng_state()
        if rng_digest(before) != rng_digest(after):
            raise RuntimeError("Checkpoint instrumentation consumed RNG state")


def train_run(group: str, seed_spec: dict[str, Any], learning_rate: float, entropy: float, timesteps: int,
              instrumented: bool = True) -> dict[str, Any]:
    directory = OUT / "training" / group / seed_spec["id"]
    summary_path = directory / "training-summary.json"
    if summary_path.exists() and (directory / "model-final.zip").exists():
        return json.loads(summary_path.read_text())
    directory.mkdir(parents=True, exist_ok=True)
    run_config = {"group": group, "learningRate": learning_rate, "entropyCoefficient": entropy, "timesteps": timesteps}
    holder: dict[str, Any] = {}

    def hook(model: InstrumentedPPO):
        holder["writer"](model)

    model, env, normalizer = build_model(seed_spec, learning_rate, entropy, instrumented, hook if instrumented else None)
    if instrumented:
        holder["writer"] = CheckpointWriter(directory, normalizer, seed_spec, run_config)
    initial_hash = policy_hash(model)
    started = time.perf_counter()
    model.learn(timesteps)
    duration = time.perf_counter() - started
    final_hash = policy_hash(model)
    atomic_model_save(model, directory / "model-final.zip")
    atomic_json(directory / "normalization-state-final.json", normalizer.state_dict())
    atomic_json(directory / "normalization-statistics-final.json", normalizer.statistics())
    summary = {
        **run_config, "seedConfiguration": seed_spec, "actualTimesteps": model.num_timesteps,
        "durationSeconds": duration, "initialPolicySha256": initial_hash, "finalPolicySha256": final_hash,
        "completedEpisodes": len(normalizer.episodes), "invalidActions": 0,
        "scenarioTrace": env.trace, "rawEpisodeRewards": normalizer.episodes,
        "optimizerDiagnostics": model.optimizer_diagnostics,
        "checkpointCount": holder["writer"].rollout if instrumented else 0,
    }
    atomic_json(summary_path, summary)
    env.close()
    return summary


def masked_distribution(model: MaskablePPO, obs: dict[str, np.ndarray], mask: np.ndarray):
    tensor = {key: torch.as_tensor(value, device=model.device).unsqueeze(0) for key, value in obs.items()}
    with torch.no_grad():
        distribution = model.policy.get_distribution(tensor, mask[None])
        logits = model.policy.candidate_logits(tensor)
    return distribution.distribution.probs.detach().cpu().numpy()[0], logits.detach().cpu().numpy()[0]


def verify_normalizer_roundtrip() -> dict[str, Any]:
    class Dummy(gym.Env):
        action_space = gym.spaces.Discrete(1)
        observation_space = gym.spaces.Box(0, 1, (1,))
        def reset(self, **kwargs): return np.zeros(1), {}
        def step(self, action): return np.zeros(1), -2.0, False, False, {}
    source = InstrumentedReturnNormalizer(Dummy())
    source.reset()
    for _ in range(5): source.step(0)
    target = InstrumentedReturnNormalizer(Dummy())
    target.load_state_dict(source.state_dict())
    return {"stateEqual": source.state_dict() == target.state_dict(), "statisticsFinite": source.statistics()["numericallyFinite"]}
