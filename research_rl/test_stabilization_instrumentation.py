from __future__ import annotations

import random
import numpy as np
import torch

from stabilization_instrumentation import InstrumentedReturnNormalizer, restore_rng, rng_digest, rng_state, verify_normalizer_roundtrip


def test_rng_snapshot_roundtrip_is_exact():
    random.seed(11); np.random.seed(12); torch.manual_seed(13)
    before = rng_state()
    random.random(); np.random.random(); torch.rand(1)
    restore_rng(before)
    assert rng_digest(before) == rng_digest(rng_state())


def test_normalizer_state_roundtrip():
    assert verify_normalizer_roundtrip() == {"stateEqual": True, "statisticsFinite": True}


def test_a3_transform_has_no_clipping_and_uses_sample_variance():
    import gymnasium as gym
    class Dummy(gym.Env):
        action_space = gym.spaces.Discrete(1)
        observation_space = gym.spaces.Box(0, 1, (1,))
        def reset(self, **kwargs): return np.zeros(1), {}
        def step(self, action): return np.zeros(1), -2.0, False, False, {}
    wrapper = InstrumentedReturnNormalizer(Dummy(), gamma=.99, epsilon=1e-8)
    wrapper.reset(); wrapper.step(0); wrapper.step(0)
    expected_variance = np.var([-2.0, -3.98], ddof=1)
    assert np.isclose(wrapper.statistics()["variance"], expected_variance)
    assert wrapper.statistics()["clipping"] is None
