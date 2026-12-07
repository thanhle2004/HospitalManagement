"""MaskablePPO policy with shared candidate scoring and invariant value pooling."""
from __future__ import annotations
from typing import Any
import numpy as np
import torch
from torch import nn
from stable_baselines3.common.torch_layers import CombinedExtractor
from sb3_contrib.common.maskable.policies import MaskableActorCriticPolicy


class CandidateAwarePolicy(MaskableActorCriticPolicy):
    """Scores every present candidate with the same network; no index parameters."""

    def __init__(self, *args: Any, **kwargs: Any):
        kwargs.setdefault("features_extractor_class", CombinedExtractor)
        kwargs.setdefault("net_arch", [])
        kwargs.setdefault("ortho_init", False)
        super().__init__(*args, **kwargs)

    def _build(self, lr_schedule):
        self.global_encoder = nn.Sequential(nn.Linear(8, 64), nn.Tanh(), nn.Linear(64, 64), nn.Tanh())
        self.candidate_encoder = nn.Sequential(nn.Linear(12, 64), nn.Tanh(), nn.Linear(64, 64), nn.Tanh())
        self.candidate_scorer = nn.Sequential(nn.Linear(128, 64), nn.Tanh(), nn.Linear(64, 1, bias=False))
        self.value_net = nn.Sequential(nn.Linear(128, 64), nn.Tanh(), nn.Linear(64, 1))
        self.optimizer = self.optimizer_class(self.parameters(), lr=lr_schedule(1), **self.optimizer_kwargs)

    def _scores_and_values(self, obs: dict[str, torch.Tensor]):
        global_latent = self.global_encoder(obs["global"].float())
        candidates = obs["candidates"].float()
        presence = obs["presence_mask"] > 0.5
        valid = obs["valid_mask"] > 0.5
        batch, count, width = candidates.shape
        logits = torch.full((batch, count), -1e8, dtype=candidates.dtype, device=candidates.device)
        present_at = presence.nonzero(as_tuple=False)
        if present_at.numel():
            encoded = self.candidate_encoder(candidates[presence].reshape(-1, width))
            joined = torch.cat((global_latent[present_at[:, 0]], encoded), dim=1)
            logits[presence] = self.candidate_scorer(joined).squeeze(1)
        pooled = torch.zeros((batch, 64), dtype=candidates.dtype, device=candidates.device)
        valid_at = valid.nonzero(as_tuple=False)
        if valid_at.numel():
            valid_encoded = self.candidate_encoder(candidates[valid].reshape(-1, width))
            pooled.index_add_(0, valid_at[:, 0], valid_encoded)
        denominator = valid.sum(dim=1, keepdim=True).clamp(min=1).to(candidates.dtype)
        values = self.value_net(torch.cat((global_latent, pooled / denominator), dim=1))
        return logits, values

    def candidate_logits(self, obs: dict[str, torch.Tensor]) -> torch.Tensor:
        return self._scores_and_values(obs)[0]

    def forward(self, obs, deterministic: bool = False, action_masks=None):
        logits, values = self._scores_and_values(obs)
        distribution = self.action_dist.proba_distribution(action_logits=logits)
        if action_masks is not None: distribution.apply_masking(action_masks)
        actions = distribution.get_actions(deterministic=deterministic)
        return actions.reshape((-1, *self.action_space.shape)), values, distribution.log_prob(actions)

    def evaluate_actions(self, obs, actions, action_masks=None):
        logits, values = self._scores_and_values(obs)
        distribution = self.action_dist.proba_distribution(action_logits=logits)
        if action_masks is not None: distribution.apply_masking(action_masks)
        return values, distribution.log_prob(actions), distribution.entropy()

    def get_distribution(self, obs, action_masks: np.ndarray | None = None):
        logits, _ = self._scores_and_values(obs)
        distribution = self.action_dist.proba_distribution(action_logits=logits)
        if action_masks is not None: distribution.apply_masking(action_masks)
        return distribution

    def predict_values(self, obs):
        return self._scores_and_values(obs)[1]
