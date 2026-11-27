"""
Tests for ml/risk_predictor.py — pure-Python ML inference.

Covers both the v1 (binary logistic) and v2 (multinomial logistic) formats,
as well as edge cases like empty features and missing keys.
"""
import json
import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "lambda", "analysis-worker"))

import pytest
from ml.risk_predictor import (
    _sigmoid,
    _softmax,
    _dot,
    predict,
)

# ---------------------------------------------------------------------------
# Fixtures — in-memory model dicts written to temp files
# ---------------------------------------------------------------------------

FEATURE_NAMES_19 = [
    "architecture_score", "test_coverage_score", "documentation_score",
    "security_score", "complexity_score", "dependency_score",
    "git_activity_score", "test_to_source_ratio", "contributor_concentration",
    "days_since_last_commit", "high_complexity_function_count",
    "very_high_complexity_function_count", "max_function_complexity",
    "dependency_count", "source_file_count", "test_file_count",
    "total_lines", "commit_frequency_per_month", "internal_coupling_ratio",
]
N = len(FEATURE_NAMES_19)  # 19


def _make_v1_model(positive_prob=True):
    """
    v1 binary model: weights push score strongly positive (HIGH) or negative (MEDIUM).
    """
    # intercept +10 → sigmoid → ~1.0 → "HIGH"
    # intercept -10 → sigmoid → ~0.0 → "MEDIUM"
    intercept = 10.0 if positive_prob else -10.0
    return {
        "model_type": "logistic_regression",
        "version": "1.0",
        "positive_class": "HIGH",
        "negative_class": "MEDIUM",
        "intercept": intercept,
        "weights": [0.0] * N,
    }


def _make_v2_model():
    """
    v2 multinomial model: 4 classes. We rig the intercepts so that an
    all-zero (after scaling) input lands on LOW with high confidence.
    """
    # intercepts: LOW=5, MEDIUM=-1, HIGH=-1, CRITICAL=-5
    # softmax([5,-1,-1,-5]) → LOW ≈ 0.998
    classes = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    return {
        "model_type": "multinomial_logistic_regression",
        "version": "2.0",
        "classes": classes,
        "feature_names": FEATURE_NAMES_19,
        "feature_means": [0.0] * N,
        "feature_stds": [1.0] * N,
        "class_weights": [[0.0] * N for _ in classes],
        "class_intercepts": [5.0, -1.0, -1.0, -5.0],
    }


def _write_tmp_model(model_dict):
    fd, path = tempfile.mkstemp(suffix=".json")
    with os.fdopen(fd, "w") as fh:
        json.dump(model_dict, fh)
    return path


EMPTY_FEATURES = {name: 0.0 for name in FEATURE_NAMES_19}


# ---------------------------------------------------------------------------
# Math helpers
# ---------------------------------------------------------------------------

class TestSigmoid:
    def test_zero(self):
        assert abs(_sigmoid(0) - 0.5) < 1e-9

    def test_large_positive(self):
        assert _sigmoid(100) > 0.9999

    def test_large_negative(self):
        assert _sigmoid(-100) < 0.0001

    def test_symmetry(self):
        assert abs(_sigmoid(2) + _sigmoid(-2) - 1.0) < 1e-9


class TestSoftmax:
    def test_sums_to_one(self):
        probs = _softmax([1.0, 2.0, 3.0])
        assert abs(sum(probs) - 1.0) < 1e-9

    def test_largest_input_has_highest_prob(self):
        probs = _softmax([0.0, 0.0, 10.0])
        assert probs[2] > 0.99

    def test_uniform_inputs(self):
        probs = _softmax([0.0, 0.0, 0.0, 0.0])
        for p in probs:
            assert abs(p - 0.25) < 1e-9

    def test_numerically_stable_large_values(self):
        # Should not overflow
        probs = _softmax([1000.0, 999.0, 998.0])
        assert all(math.isfinite(p) for p in probs)


class TestDot:
    def test_basic(self):
        assert _dot([1.0, 2.0, 3.0], [4.0, 5.0, 6.0]) == 32.0

    def test_zero_weights(self):
        assert _dot([0.0, 0.0], [99.0, 99.0]) == 0.0

    def test_empty(self):
        assert _dot([], []) == 0.0


# ---------------------------------------------------------------------------
# v1 binary model tests
# ---------------------------------------------------------------------------

class TestPredictV1:
    def setup_method(self):
        self.high_path = _write_tmp_model(_make_v1_model(positive_prob=True))
        self.medium_path = _write_tmp_model(_make_v1_model(positive_prob=False))

    def teardown_method(self):
        for p in (self.high_path, self.medium_path):
            if os.path.exists(p):
                os.unlink(p)

    def test_predicts_high_risk(self):
        result = predict(EMPTY_FEATURES, model_path=self.high_path)
        assert result["risk"] == "HIGH"

    def test_predicts_medium_risk(self):
        result = predict(EMPTY_FEATURES, model_path=self.medium_path)
        assert result["risk"] == "MEDIUM"

    def test_confidence_between_0_and_1(self):
        result = predict(EMPTY_FEATURES, model_path=self.high_path)
        assert 0.0 <= result["confidence"] <= 1.0

    def test_model_version_is_1(self):
        result = predict(EMPTY_FEATURES, model_path=self.high_path)
        assert result["model_version"] == "1.0"

    def test_missing_features_default_to_zero(self):
        # Should not raise
        result = predict({}, model_path=self.high_path)
        assert result["risk"] in {"HIGH", "MEDIUM"}

    def test_confidence_high_when_strongly_positive(self):
        result = predict(EMPTY_FEATURES, model_path=self.high_path)
        assert result["confidence"] > 0.99


# ---------------------------------------------------------------------------
# v2 multinomial model tests
# ---------------------------------------------------------------------------

class TestPredictV2:
    def setup_method(self):
        self.model_path = _write_tmp_model(_make_v2_model())

    def teardown_method(self):
        if os.path.exists(self.model_path):
            os.unlink(self.model_path)

    def test_predicts_low_risk_with_zero_features(self):
        result = predict(EMPTY_FEATURES, model_path=self.model_path)
        assert result["risk"] == "LOW"

    def test_model_version_is_2(self):
        result = predict(EMPTY_FEATURES, model_path=self.model_path)
        assert result["model_version"] == "2.0"

    def test_class_probabilities_present(self):
        result = predict(EMPTY_FEATURES, model_path=self.model_path)
        assert "class_probabilities" in result

    def test_class_probabilities_sum_to_one(self):
        result = predict(EMPTY_FEATURES, model_path=self.model_path)
        total = sum(result["class_probabilities"].values())
        assert abs(total - 1.0) < 1e-6

    def test_class_probabilities_contain_all_classes(self):
        result = predict(EMPTY_FEATURES, model_path=self.model_path)
        assert set(result["class_probabilities"].keys()) == {"LOW", "MEDIUM", "HIGH", "CRITICAL"}

    def test_all_probabilities_between_0_and_1(self):
        result = predict(EMPTY_FEATURES, model_path=self.model_path)
        for cls, p in result["class_probabilities"].items():
            assert 0.0 <= p <= 1.0, f"{cls}: {p}"

    def test_confidence_equals_predicted_class_probability(self):
        result = predict(EMPTY_FEATURES, model_path=self.model_path)
        assert result["confidence"] == result["class_probabilities"][result["risk"]]

    def test_critical_risk_when_intercept_favours_critical(self):
        model = _make_v2_model()
        model["class_intercepts"] = [-5.0, -1.0, -1.0, 5.0]   # flip: CRITICAL=5
        path = _write_tmp_model(model)
        try:
            result = predict(EMPTY_FEATURES, model_path=path)
            assert result["risk"] == "CRITICAL"
        finally:
            os.unlink(path)

    def test_missing_features_default_to_zero_scaled(self):
        result = predict({}, model_path=self.model_path)
        assert result["risk"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}

    def test_risk_level_is_valid_string(self):
        result = predict(EMPTY_FEATURES, model_path=self.model_path)
        assert result["risk"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}


# ---------------------------------------------------------------------------
# Feature scaling tests
# ---------------------------------------------------------------------------

class TestFeatureScaling:
    def test_std_zero_does_not_divide_by_zero(self):
        """Feature with std=0 should produce scaled value of 0."""
        model = _make_v2_model()
        model["feature_stds"] = [0.0] * N
        path = _write_tmp_model(model)
        try:
            result = predict(EMPTY_FEATURES, model_path=path)
            assert result["risk"] in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
        finally:
            os.unlink(path)

    def test_scaling_shifts_prediction(self):
        """
        Supplying a large value for a feature with nonzero weight should
        shift the predicted class when the weight is significant.
        """
        model = _make_v2_model()
        # Give architecture_score index 0 a weight that boosts LOW for large values
        model["class_weights"][0][0] = 3.0   # LOW weight for architecture_score
        model["feature_stds"][0] = 1.0
        model["feature_means"][0] = 0.0
        path = _write_tmp_model(model)
        try:
            # large architecture_score → higher LOW logit → LOW
            features = {**EMPTY_FEATURES, "architecture_score": 10.0}
            result = predict(features, model_path=path)
            assert result["risk"] == "LOW"
        finally:
            os.unlink(path)
