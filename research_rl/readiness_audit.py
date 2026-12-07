"""Phase AI-3A bridge profiling and compatibility audit. Never starts training."""
from __future__ import annotations
import argparse
import importlib
import json
import statistics
import time
from pathlib import Path
import numpy as np
import psutil
from gymnasium.utils.env_checker import check_env
from hospital_routing_env import HospitalRoutingEnv

def pct(values: list[float], p: float) -> float:
    return float(np.percentile(np.asarray(values), p)) if values else 0.0

def profile_case(profile: str, workflow: str, seeds: list[int]) -> dict:
    startups: list[float] = []; resets: list[float] = []; steps: list[float] = []; episodes: list[float] = []; memories: list[int] = []; decisions = 0
    for seed in seeds:
        start = time.perf_counter(); env = HospitalRoutingEnv({"patientCount": 20, "workflow": workflow, "processingProfile": profile}, timeout_seconds=30); startups.append((time.perf_counter() - start) * 1000)
        try:
            start = time.perf_counter(); observation, _ = env.reset(seed=seed); resets.append((time.perf_counter() - start) * 1000); assert env.observation_space.contains(observation)
            episode_start = time.perf_counter(); terminated = False
            while not terminated:
                mask = env.action_masks(); valid = np.flatnonzero(mask); assert len(valid) and len(valid) == int(mask.sum())
                before = time.perf_counter(); observation, _, terminated, truncated, _ = env.step(int(valid[seed % len(valid)])); steps.append((time.perf_counter() - before) * 1000)
                assert not truncated and env.observation_space.contains(observation); decisions += 1
                memories.append(psutil.Process(env._process.pid).memory_info().rss)
            episodes.append((time.perf_counter() - episode_start) * 1000)
        finally: env.close()
    duration_seconds = sum(episodes) / 1000
    return {"profile": profile, "workflow": workflow, "runs": len(seeds), "startupMsMedian": statistics.median(startups), "resetMsMedian": statistics.median(resets), "stepMsMean": statistics.mean(steps), "stepMsP50": pct(steps, 50), "stepMsP95": pct(steps, 95), "stepMsP99": pct(steps, 99), "episodeMsMedian": statistics.median(episodes), "decisionsPerSecond": decisions / duration_seconds, "peakChildRssBytes": max(memories)}

def main() -> None:
    parser = argparse.ArgumentParser(); parser.add_argument("--output", type=Path); parser.add_argument("--seeds", type=int, default=3); args = parser.parse_args()
    compatibility = {}
    for module in ["gymnasium", "numpy", "torch", "stable_baselines3", "sb3_contrib"]:
        loaded = importlib.import_module(module); compatibility[module] = getattr(loaded, "__version__", "available")
    check = HospitalRoutingEnv({"patientCount": 2, "workflow": "SEQUENTIAL", "processingProfile": "HOMOGENEOUS"}, timeout_seconds=30)
    try: check_env(check, skip_render_check=True)
    finally: check.close()
    cases = [profile_case(profile, workflow, list(range(31_000_101, 31_000_101 + args.seeds))) for profile in ["HOMOGENEOUS", "HETEROGENEOUS"] for workflow in ["INDEPENDENT", "SEQUENTIAL", "PARTIAL"]]
    report = {"schemaVersion": 1, "status": "PASS", "trainingStarted": False, "compatibility": compatibility, "gymnasiumChecker": "PASS", "maskablePpoInterface": "PASS: native action_masks()", "cases": cases}
    text = json.dumps(report, indent=2)
    if args.output: args.output.parent.mkdir(parents=True, exist_ok=True); args.output.write_text(text + "\n", encoding="utf-8")
    print(text)
if __name__ == "__main__": main()
