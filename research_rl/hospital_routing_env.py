"""Gymnasium bridge to the authoritative TypeScript benchmark simulator."""
from __future__ import annotations
import json
import os
import subprocess
import threading
from pathlib import Path
from typing import Any
import gymnasium as gym
import numpy as np

OBSERVATION_SIZE = 1249
MAX_ACTIONS = 4096
GLOBAL_FEATURES_V2 = 8
CANDIDATE_FEATURES_V2 = 12

class MaskedDiscrete(gym.spaces.Discrete):
    """Discrete space whose default samples respect the environment's current mask."""
    def __init__(self, n: int):
        super().__init__(n)
        self.current_mask = np.zeros(n, dtype=np.int8)

    def sample(self, mask=None, probability=None):
        effective = self.current_mask if mask is None else mask
        return super().sample(mask=effective, probability=probability)

class HospitalRoutingEnv(gym.Env[np.ndarray, int]):
    metadata = {"render_modes": []}

    def __init__(self, config: dict[str, Any] | None = None, timeout_seconds: float = 10.0, observation_schema: int = 1):
        super().__init__()
        self.config = config or {"patientCount": 100, "workflow": "INDEPENDENT", "processingProfile": "HOMOGENEOUS"}
        self.timeout_seconds = timeout_seconds
        self.observation_schema = observation_schema
        if observation_schema == 2:
            self.observation_space = gym.spaces.Dict({
                "global": gym.spaces.Box(-np.inf, np.inf, shape=(GLOBAL_FEATURES_V2,), dtype=np.float32),
                "candidates": gym.spaces.Box(-np.inf, np.inf, shape=(MAX_ACTIONS, CANDIDATE_FEATURES_V2), dtype=np.float32),
                "presence_mask": gym.spaces.Box(0.0, 1.0, shape=(MAX_ACTIONS,), dtype=np.float32),
                "valid_mask": gym.spaces.Box(0.0, 1.0, shape=(MAX_ACTIONS,), dtype=np.float32),
            })
        else:
            self.observation_space = gym.spaces.Box(0.0, np.finfo(np.float32).max, shape=(OBSERVATION_SIZE,), dtype=np.float32)
        self.action_space = MaskedDiscrete(MAX_ACTIONS)
        backend = Path(__file__).resolve().parents[1] / "Backend"
        executable = backend / "node_modules" / ".bin" / ("ts-node.cmd" if os.name == "nt" else "ts-node")
        self._process = subprocess.Popen(
            [str(executable), "--transpile-only", "src/modules/simulation/research-routing/research-bridge.ts"],
            cwd=backend, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, bufsize=1,
        )
        self._id = 0
        self._mask = np.zeros(MAX_ACTIONS, dtype=np.int8)

    def _request(self, payload: dict[str, Any]) -> dict[str, Any]:
        if self._process.poll() is not None: raise RuntimeError("TypeScript simulator bridge exited")
        self._id += 1; payload["id"] = self._id
        assert self._process.stdin and self._process.stdout
        self._process.stdin.write(json.dumps(payload, separators=(",", ":")) + "\n"); self._process.stdin.flush()
        holder: list[str] = []
        thread = threading.Thread(target=lambda: holder.append(self._process.stdout.readline()), daemon=True); thread.start(); thread.join(self.timeout_seconds)
        if thread.is_alive(): self.close(); raise TimeoutError("TypeScript simulator bridge timed out")
        if not holder or not holder[0]: raise RuntimeError("TypeScript simulator bridge closed stdout")
        response = json.loads(holder[0])
        if not response.get("ok"): raise ValueError(response.get("error", "Unknown bridge error"))
        return response

    def _decode(self, response: dict[str, Any]):
        mask = np.asarray(response.get("actionMask", []), dtype=np.int8)
        self._mask.fill(0); self._mask[: len(mask)] = mask
        self.action_space.current_mask = self._mask.copy()
        if self.observation_schema == 2:
            encoded = response.get("candidateObservation")
            candidates = np.zeros((MAX_ACTIONS, CANDIDATE_FEATURES_V2), dtype=np.float32)
            presence = np.zeros(MAX_ACTIONS, dtype=np.float32)
            valid = np.zeros(MAX_ACTIONS, dtype=np.float32)
            global_features = np.zeros(GLOBAL_FEATURES_V2, dtype=np.float32)
            if encoded:
                count = len(encoded["candidates"])
                if count > MAX_ACTIONS: raise ValueError("Candidate observation exceeds MAX_ACTIONS")
                candidates[:count] = np.asarray(encoded["candidates"], dtype=np.float32)
                presence[:count] = np.asarray(encoded["presenceMask"], dtype=np.float32)
                valid[:count] = np.asarray(encoded["validMask"], dtype=np.float32)
                global_features[:] = np.asarray(encoded["global"], dtype=np.float32)
            observation = {"global": global_features, "candidates": candidates, "presence_mask": presence, "valid_mask": valid}
        else:
            observation = np.asarray(response["observation"], dtype=np.float32)
        return observation, float(response.get("reward", 0.0)), bool(response["terminated"]), bool(response["truncated"]), response.get("info", {})

    def reset(self, *, seed: int | None = None, options: dict[str, Any] | None = None):
        super().reset(seed=seed); actual_seed = 0 if seed is None else seed
        response = self._request({"command": "reset", "seed": actual_seed, "config": {**self.config, **(options or {})}})
        observation, _, _, _, info = self._decode(response); return observation, info

    def step(self, action: int): return self._decode(self._request({"command": "step", "action": int(action)}))
    def policy_step(self, policy: str): return self._decode(self._request({"command": "policyStep", "policy": policy}))
    def score_system(self) -> dict[str, Any]: return self._request({"command": "scoreSystem"})["decision"]
    def action_masks(self) -> np.ndarray: return self._mask.astype(bool, copy=True)
    def close(self):
        process = getattr(self, "_process", None)
        if not process or process.poll() is not None: return
        try: self._request({"command": "close"})
        except Exception: pass
        finally:
            if process.poll() is None: process.terminate()
            try: process.wait(timeout=2)
            except subprocess.TimeoutExpired: process.kill()
