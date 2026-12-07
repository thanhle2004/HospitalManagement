import numpy as np
import pytest
import json
from pathlib import Path
gym = pytest.importorskip("gymnasium")
from gymnasium.utils.env_checker import check_env
from hospital_routing_env import HospitalRoutingEnv
from preprocessing import preprocess_v1

def test_checker_and_deterministic_reset():
    env = HospitalRoutingEnv({"patientCount": 2, "workflow": "SEQUENTIAL", "processingProfile": "HOMOGENEOUS"}, timeout_seconds=30)
    try:
        first, _ = env.reset(seed=42); second, _ = env.reset(seed=42)
        assert np.array_equal(first, second)
        assert env.action_masks().any()
        check_env(env, skip_render_check=True)
    finally: env.close()

def test_invalid_action_error_and_cleanup():
    env = HospitalRoutingEnv({"patientCount": 1, "workflow": "SEQUENTIAL", "processingProfile": "HOMOGENEOUS"}, timeout_seconds=30)
    try:
        env.reset(seed=1)
        invalid = int(np.flatnonzero(~env.action_masks())[0])
        with pytest.raises(ValueError): env.step(invalid)
    finally:
        env.close()
    assert env._process.poll() is not None

def test_training_config_and_maskable_ppo_imports_without_training():
    from stable_baselines3 import __version__ as sb3_version
    from sb3_contrib import MaskablePPO
    config = json.loads((Path(__file__).parent / "training-config.v1.json").read_text(encoding="utf-8"))
    assert MaskablePPO.__name__ == "MaskablePPO" and sb3_version
    assert config["algorithm"] == "MaskablePPO"
    assert config["hyperparameters"] == {"learningRate": 3e-4, "gamma": .99, "nSteps": 512, "batchSize": 64, "entropyCoefficient": .01}
    train = set(range(config["seeds"]["training"]["start"], config["seeds"]["training"]["start"] + config["seeds"]["training"]["count"]))
    validation = set(range(config["seeds"]["validation"]["start"], config["seeds"]["validation"]["start"] + config["seeds"]["validation"]["count"]))
    frozen = set(range(config["seeds"]["frozenFinalEvaluation"]["start"], config["seeds"]["frozenFinalEvaluation"]["start"] + config["seeds"]["frozenFinalEvaluation"]["count"]))
    assert train.isdisjoint(validation) and train.isdisjoint(frozen) and validation.isdisjoint(frozen)

def test_preprocessing_is_deterministic_and_preserves_presence_masks():
    env = HospitalRoutingEnv({"patientCount": 1, "workflow": "INDEPENDENT", "processingProfile": "HETEROGENEOUS"}, timeout_seconds=30)
    try: observation, _ = env.reset(seed=31_000_001)
    finally: env.close()
    first = preprocess_v1(observation); second = preprocess_v1(observation)
    assert np.array_equal(first, second) and np.isfinite(first).all()
    assert first[1] == observation[1] == 1
    assert first[1 + 32 * 7] == observation[1 + 32 * 7] == 1
