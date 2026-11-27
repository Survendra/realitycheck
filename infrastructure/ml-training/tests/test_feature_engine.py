"""
Tests for ml/feature_engine.py — feature extraction from raw metrics.
"""
import sys
import os

# Allow importing the Lambda module directly from tests/
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "lambda", "analysis-worker"))

import pytest
from ml.feature_engine import (
    FEATURE_NAMES,
    build_features,
    build_ml_input,
    feature_vector,
)


FULL_METRICS = {
    "architecture_score": 72.0,
    "documentation_score": 65.0,
    "security_score": 88.0,
    "complexity_score": 70.0,
    "dependency_risk_score": 90.0,
    "test_to_source_ratio": 18.5,
    "contributor_concentration": 45.0,
    "days_since_last_commit": 7,
    "high_complexity_function_count": 3,
    "very_high_complexity_function_count": 1,
    "max_function_complexity": 22,
    "dependency_count": 35,
    "source_file_count": 50,
    "test_files_detected": 20,
    "total_lines": 8000,
    "commit_frequency_per_month": 12.0,
    "internal_coupling_ratio": 0.15,
}

FULL_SCORES = {
    "architecture": 72.0,
    "test_coverage": 68.0,
    "documentation": 65.0,
    "security": 88.0,
    "code_complexity": 70.0,
    "dependency": 90.0,
    "git_activity": 85.0,
}


class TestBuildFeatures:
    def test_all_keys_present(self):
        f = build_features(FULL_METRICS, FULL_SCORES)
        for name in FEATURE_NAMES:
            assert name in f, f"Missing feature: {name}"

    def test_scores_come_from_scores_dict_when_provided(self):
        f = build_features(FULL_METRICS, FULL_SCORES)
        assert f["architecture_score"] == 72.0
        assert f["test_coverage_score"] == 68.0
        assert f["git_activity_score"] == 85.0

    def test_scores_fall_back_to_metrics_when_scores_absent(self):
        f = build_features(FULL_METRICS)   # no scores kwarg
        assert f["architecture_score"] == 72.0
        assert f["documentation_score"] == 65.0
        assert f["security_score"] == 88.0

    def test_integer_fields_are_floats(self):
        f = build_features(FULL_METRICS, FULL_SCORES)
        assert isinstance(f["days_since_last_commit"], float)
        assert isinstance(f["source_file_count"], float)

    def test_missing_metrics_default_to_zero(self):
        f = build_features({}, {})
        for name in FEATURE_NAMES:
            assert f[name] == 0.0 or f[name] == 0

    def test_non_numeric_values_default_to_zero(self):
        bad = {"architecture_score": "not-a-number", "dependency_count": None}
        f = build_features(bad, {})
        assert f["architecture_score"] == 0.0
        assert f["dependency_count"] == 0

    def test_test_file_count_maps_from_test_files_detected(self):
        metrics = {"test_files_detected": 15}
        f = build_features(metrics, {})
        assert f["test_file_count"] == 15.0

    def test_dependency_score_maps_from_dependency_risk_score(self):
        metrics = {"dependency_risk_score": 77.0}
        f = build_features(metrics, {})
        assert f["dependency_score"] == 77.0


class TestFeatureVector:
    def test_vector_length_matches_feature_names(self):
        f = build_features(FULL_METRICS, FULL_SCORES)
        vec = feature_vector(f)
        assert len(vec) == len(FEATURE_NAMES)

    def test_vector_order_matches_feature_names(self):
        f = build_features(FULL_METRICS, FULL_SCORES)
        vec = feature_vector(f)
        for i, name in enumerate(FEATURE_NAMES):
            assert vec[i] == float(f[name])

    def test_vector_elements_are_floats(self):
        f = build_features(FULL_METRICS, FULL_SCORES)
        vec = feature_vector(f)
        assert all(isinstance(v, float) for v in vec)


class TestBuildMlInput:
    def test_returns_all_keys(self):
        result = build_ml_input(FULL_METRICS, FULL_SCORES)
        assert "features" in result
        assert "feature_names" in result
        assert "vector" in result

    def test_feature_names_match_constant(self):
        result = build_ml_input(FULL_METRICS, FULL_SCORES)
        assert result["feature_names"] == FEATURE_NAMES

    def test_vector_and_features_consistent(self):
        result = build_ml_input(FULL_METRICS, FULL_SCORES)
        for i, name in enumerate(FEATURE_NAMES):
            assert result["vector"][i] == float(result["features"][name])
