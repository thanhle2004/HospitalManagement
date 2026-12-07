"""Focused regression tests for the Phase AI-4A artifact-only analysis."""
from __future__ import annotations

import unittest

import numpy as np

from analyze_routing_opportunity import CONFIG, rank_average, spearman


class RoutingOpportunityAnalysisTests(unittest.TestCase):
    def test_average_ranks_are_stable_for_ties(self) -> None:
        actual = rank_average(np.asarray([3.0, 1.0, 1.0, 2.0]))
        np.testing.assert_array_equal(actual, np.asarray([4.0, 1.5, 1.5, 3.0]))

    def test_score_alignment_uses_negative_wait(self) -> None:
        waits = np.asarray([30.0, 10.0, 20.0])
        aligned_logits = np.asarray([-30.0, -10.0, -20.0])
        self.assertAlmostEqual(spearman(aligned_logits, -waits), 1.0)

    def test_constant_scores_have_no_defined_rank_correlation(self) -> None:
        self.assertIsNone(spearman([1.0, 1.0], [-1.0, -2.0]))

    def test_diagnostic_seeds_do_not_overlap_frozen_final_seeds(self) -> None:
        frozen = set(range(20261001, 20261031))
        configured = {
            int(seed)
            for key, value in CONFIG.items()
            if "seed" in key.lower()
            for seed in (value if isinstance(value, list) else [value])
            if isinstance(seed, int)
        }
        self.assertTrue(configured.isdisjoint(frozen))


if __name__ == "__main__":
    unittest.main()
