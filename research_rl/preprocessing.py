"""Deterministic feature-aware preprocessing for observation schema v1."""
from __future__ import annotations
import json
from pathlib import Path
import gymnasium as gym
import numpy as np
from hospital_routing_env import OBSERVATION_SIZE

STEP_COUNT, STEP_WIDTH, ROOM_COUNT, ROOM_WIDTH = 32, 7, 128, 8

def preprocess_v1(observation: np.ndarray) -> np.ndarray:
    value = np.asarray(observation, dtype=np.float32).copy()
    value[0] /= 20_000.0
    for row in range(STEP_COUNT):
        offset = 1 + row * STEP_WIDTH
        value[offset + 1] = 0.0  # display order is already encoded by row position
        value[offset + 2] /= 4.0  # lifecycle progress
        value[offset + 4] /= 5.0
        value[offset + 5] /= 900.0
        value[offset + 6] = 0.0  # arbitrary strategy identifier
    room_base = 1 + STEP_COUNT * STEP_WIDTH
    for row in range(ROOM_COUNT):
        offset = room_base + row * ROOM_WIDTH
        value[offset + 1] = 0.0  # room identity is already encoded by row position
        value[offset + 3] /= 4.0
        value[offset + 4] /= 4.0
        value[offset + 5] /= 100.0
        value[offset + 6] /= 90_000.0
        value[offset + 7] /= 900.0
    return value

class FeatureAwareObservation(gym.ObservationWrapper):
    def __init__(self, env):
        super().__init__(env)
        self.observation_space = gym.spaces.Box(0.0, np.finfo(np.float32).max, shape=(OBSERVATION_SIZE,), dtype=np.float32)
    def observation(self, observation): return preprocess_v1(observation)
    def action_masks(self): return self.env.action_masks()

def save_preprocessing(path: Path) -> None:
    path.write_text(json.dumps({"schemaVersion": 1, "name": "feature-aware-v1", "learnedStatistics": False, "timeScaleSeconds": 20000, "expectedDurationScaleSeconds": 900, "workloadScaleSeconds": 90000, "queueScale": 100, "ordinalIdentifiers": "zeroed; row position preserves identity", "binaryAndPresenceMasks": "unchanged"}, indent=2) + "\n", encoding="utf-8")
