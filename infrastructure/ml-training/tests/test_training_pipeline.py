"""
Tests for the training pipeline — dataset generation and model training.

These are integration-level tests that run the full generate → train cycle
and verify the exported JSON artifact meets the contract expected by Lambda.
"""
import csv
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "lambda", "analysis-worker"))

import pytest
from generate_dataset import FEATURE_NAMES, generate_dataset, write_csv
from train_model import load_dataset, train, FEATURE_NAMES as TRAIN_FEATURE_NAMES
from ml.risk_predictor import predict, FEATURE_NAMES as PREDICTOR_FEATURE_NAMES


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _tmp_csv(rows):
    fd, path = tempfile.mkstemp(suffix=".csv")
    os.close(fd)
    write_csv(rows, path)
    return path


def _tmp_model_path():
    fd, path = tempfile.mkstemp(suffix=".json")
    os.close(fd)
    return path


# ---------------------------------------------------------------------------
# Dataset generation
# ---------------------------------------------------------------------------

class TestGenerateDataset:
    def test_generates_expected_count(self):
        rows = generate_dataset(n_samples=100, seed=0)
        assert len(rows) == 100

    def test_all_feature_keys_present(self):
        rows = generate_dataset(n_samples=20, seed=1)
        for row in rows:
            for name in FEATURE_NAMES:
                assert name in row, f"Missing feature: {name}"

    def test_all_risk_labels_valid(self):
        rows = generate_dataset(n_samples=200, seed=2)
        valid = {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
        for row in rows:
            assert row["risk_label"] in valid

    def test_all_four_classes_present_in_large_dataset(self):
        rows = generate_dataset(n_samples=400, seed=3)
        labels = {row["risk_label"] for row in rows}
        assert labels == {"LOW", "MEDIUM", "HIGH", "CRITICAL"}

    def test_score_features_clamped_to_0_100(self):
        rows = generate_dataset(n_samples=200, seed=4)
        for row in rows:
            for name in FEATURE_NAMES:
                if name.endswith("_score"):
                    val = float(row[name])
                    assert 0.0 <= val <= 100.0, f"{name}={val}"

    def test_days_since_last_commit_non_negative(self):
        rows = generate_dataset(n_samples=100, seed=5)
        for row in rows:
            assert float(row["days_since_last_commit"]) >= 0

    def test_deterministic_with_same_seed(self):
        rows1 = generate_dataset(n_samples=50, seed=99)
        rows2 = generate_dataset(n_samples=50, seed=99)
        # Same seed → same sample_id order and same labels
        for r1, r2 in zip(rows1, rows2):
            assert r1["sample_id"] == r2["sample_id"]
            assert r1["risk_label"] == r2["risk_label"]

    def test_different_seeds_produce_different_data(self):
        rows1 = generate_dataset(n_samples=50, seed=1)
        rows2 = generate_dataset(n_samples=50, seed=2)
        labels1 = [r["risk_label"] for r in rows1]
        labels2 = [r["risk_label"] for r in rows2]
        assert labels1 != labels2


# ---------------------------------------------------------------------------
# CSV serialisation
# ---------------------------------------------------------------------------

class TestWriteCsv:
    def test_csv_contains_all_columns(self):
        rows = generate_dataset(n_samples=10, seed=0)
        path = _tmp_csv(rows)
        try:
            with open(path, newline="") as fh:
                reader = csv.DictReader(fh)
                header = reader.fieldnames
            for name in FEATURE_NAMES:
                assert name in header
            assert "risk_label" in header
        finally:
            os.unlink(path)

    def test_row_count_matches(self):
        rows = generate_dataset(n_samples=30, seed=0)
        path = _tmp_csv(rows)
        try:
            with open(path, newline="") as fh:
                data = list(csv.DictReader(fh))
            assert len(data) == 30
        finally:
            os.unlink(path)


# ---------------------------------------------------------------------------
# Training pipeline
# ---------------------------------------------------------------------------

class TestTrainingPipeline:
    """
    Full generate → train cycle. Uses a small dataset (100 samples) so the
    test completes quickly.
    """

    @pytest.fixture(autouse=True)
    def setup(self, tmp_path):
        self.dataset_path = str(tmp_path / "dataset.csv")
        self.model_path = str(tmp_path / "risk_model.json")
        rows = generate_dataset(n_samples=200, seed=42)
        write_csv(rows, self.dataset_path)

    def _run_train(self):
        import train_model as tm
        original_out = tm.MODEL_OUT
        original_eval = tm.EVAL_OUT
        fd, eval_path = tempfile.mkstemp(suffix=".json")
        os.close(fd)
        tm.MODEL_OUT = self.model_path
        tm.EVAL_OUT = eval_path
        try:
            metrics = tm.train(self.dataset_path, test_size=0.20, verbose=False)
        finally:
            tm.MODEL_OUT = original_out
            tm.EVAL_OUT = original_eval
            if os.path.exists(eval_path):
                os.unlink(eval_path)
        return metrics

    def test_model_file_created(self):
        self._run_train()
        assert os.path.exists(self.model_path)

    def test_model_json_is_valid(self):
        self._run_train()
        with open(self.model_path) as fh:
            model = json.load(fh)
        assert isinstance(model, dict)

    def test_model_has_required_keys(self):
        self._run_train()
        with open(self.model_path) as fh:
            model = json.load(fh)
        required = {
            "model_type", "version", "classes", "feature_names",
            "feature_means", "feature_stds", "class_weights", "class_intercepts",
        }
        for key in required:
            assert key in model, f"Missing key: {key}"

    def test_model_classes_are_correct(self):
        self._run_train()
        with open(self.model_path) as fh:
            model = json.load(fh)
        assert model["classes"] == ["LOW", "MEDIUM", "HIGH", "CRITICAL"]

    def test_model_feature_count_matches_feature_names(self):
        self._run_train()
        with open(self.model_path) as fh:
            model = json.load(fh)
        n = len(model["feature_names"])
        assert len(model["feature_means"]) == n
        assert len(model["feature_stds"]) == n
        assert all(len(w) == n for w in model["class_weights"])

    def test_model_is_loadable_by_predictor(self):
        self._run_train()
        features = {name: 50.0 for name in PREDICTOR_FEATURE_NAMES}
        result = predict(features, model_path=self.model_path)
        assert result["risk"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}

    def test_predictor_returns_all_classes_in_probabilities(self):
        self._run_train()
        features = {name: 50.0 for name in PREDICTOR_FEATURE_NAMES}
        result = predict(features, model_path=self.model_path)
        assert set(result["class_probabilities"].keys()) == {"LOW", "MEDIUM", "HIGH", "CRITICAL"}

    def test_evaluation_accuracy_returned(self):
        metrics = self._run_train()
        assert "test_accuracy" in metrics
        assert 0.0 <= metrics["test_accuracy"] <= 1.0

    def test_evaluation_cv_accuracy_returned(self):
        metrics = self._run_train()
        assert "cv_accuracy_mean" in metrics
        assert 0.0 <= metrics["cv_accuracy_mean"] <= 1.0

    def test_model_accuracy_above_chance(self):
        """
        With 4 classes and imbalanced data the minimum acceptable accuracy
        is > 0.40 (chance = 0.25). A well-structured synthetic dataset
        should easily exceed this.
        """
        metrics = self._run_train()
        assert metrics["test_accuracy"] > 0.40, (
            f"Accuracy {metrics['test_accuracy']:.3f} is too low — model is "
            "not learning from the features."
        )

    def test_feature_names_match_predictor(self):
        self._run_train()
        with open(self.model_path) as fh:
            model = json.load(fh)
        assert model["feature_names"] == PREDICTOR_FEATURE_NAMES


# ---------------------------------------------------------------------------
# Feature name consistency across all modules
# ---------------------------------------------------------------------------

class TestFeatureNameConsistency:
    def test_generator_and_trainer_use_same_features(self):
        assert FEATURE_NAMES == TRAIN_FEATURE_NAMES

    def test_trainer_and_predictor_use_same_features(self):
        assert TRAIN_FEATURE_NAMES == PREDICTOR_FEATURE_NAMES
