"""Input contract tests; no training, dataset generation, or reserved seeds."""
import unittest
import numpy as np
from lab_inference import validate_mask, decode, probe, MODELS

class LabInferenceTests(unittest.TestCase):
    def request(self):
        return {'mask':[0,1,0], 'candidateObservation':{'schemaVersion':2,'global':[0.0]*8,'candidates':[[0.0]*12]*3,'presenceMask':[1]*3,'validMask':[0,1,0]}}
    def test_mask_padding_and_validity(self):
        mask = validate_mask(self.request())
        self.assertEqual(mask.shape, (4096,)); self.assertEqual(np.flatnonzero(mask).tolist(), [1])
        for values in ([], [0,0], [2,1], [1]*4097, [[1]]):
            with self.assertRaises(ValueError): validate_mask({'mask': values})
    def test_feature_shape_and_identity(self):
        request = self.request(); mask = validate_mask(request)
        decoded = decode(request, mask)
        self.assertEqual(decoded['candidates'].shape, (4096,12))
        request['candidateObservation']['validMask'] = [1,0,0]
        with self.assertRaises(ValueError): decode(request,mask)
    def test_nonfinite_schema_rejected(self):
        request = self.request(); request['candidateObservation']['global'][0] = float('nan')
        with self.assertRaises(ValueError): decode(request,validate_mask(request))
    def test_probe_rejects_invalid_and_nondeterministic_output(self):
        with self.assertRaises(ValueError): probe(lambda request: 4095)
        calls = iter([1,2])
        with self.assertRaises(ValueError): probe(lambda request: next(calls))
    def test_only_registered_artifacts(self):
        self.assertEqual(set(MODELS), {'INITIAL_PPO','CANDIDATE_PPO','CANDIDATE_VALUE'})
    def test_saved_value_model_matches_original_selection_semantics(self):
        import torch
        from pathlib import Path
        from lab_inference import load
        from train_counterfactual_value import CandidateValueModel, model_input
        from hospital_routing_env import HospitalRoutingEnv
        path = Path(__file__).parent / MODELS['CANDIDATE_VALUE'][0]
        saved = torch.load(path, map_location='cpu', weights_only=True)
        reference = CandidateValueModel(); reference.load_state_dict(saved['stateDict']); reference.eval()
        predict, metadata = load('CANDIDATE_VALUE')
        self.assertTrue(metadata['parametersFrozen'])
        with_environment = HospitalRoutingEnv({'patientCount':4,'workflow':'PARTIAL','processingProfile':'HETEROGENEOUS'}, observation_schema=2)
        try:
            obs, info = with_environment.reset(seed=90003051)
            done = False
            while not done:
                catalog = info['actionCatalog']; valid = np.flatnonzero(with_environment.action_masks())
                system_action = with_environment.score_system()['action']; system = next(i for i, action in enumerate(catalog) if action == system_action)
                alternatives = [int(i) for i in valid if i != system]; expected = system
                if alternatives:
                    batch = np.stack([model_input(obs, valid, i, system) for i in alternatives])
                    with torch.no_grad(): scores = reference(torch.from_numpy(batch)).numpy()
                    best = int(np.argmin(scores))
                    if scores[best]*1000 < -saved['selectedThresholdMs']: expected = alternatives[best]
                count = len(catalog); mask = with_environment.action_masks()[:count].astype(int).tolist()
                request = {'mask':mask,'systemIndex':system,'candidateObservation':{'schemaVersion':2,'global':obs['global'].tolist(),'candidates':obs['candidates'][:count].tolist(),'presenceMask':[1]*count,'validMask':mask}}
                choice = predict(request)
                self.assertEqual(choice, expected); self.assertEqual(predict(request), choice)
                diagnostic = predict.diagnostics
                self.assertEqual(diagnostic['modelEvaluated'], bool(alternatives))
                self.assertEqual(diagnostic['alternativeProposed'], bool(alternatives))
                self.assertEqual(diagnostic['acceptedAlternative'], choice != system)
                self.assertEqual(diagnostic['explicitFallback'], choice == system)
                self.assertEqual(diagnostic['conservativeRejection'], bool(alternatives) and choice == system)
                if alternatives:
                    self.assertEqual([row['index'] for row in diagnostic['candidateScores']], alternatives)
                    np.testing.assert_array_equal([row['valueSeconds'] for row in diagnostic['candidateScores']], scores)
                obs, _, done, _, info = with_environment.step(choice)
            self.assertEqual(predict.parameter_hash(), metadata['parameterHash'])
        finally: with_environment.close()

if __name__ == '__main__': unittest.main()
