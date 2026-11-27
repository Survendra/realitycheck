"""
ML Feature Engine for RealityCheck.

Converts deterministic repository analysis metrics into
a stable feature vector for the ML risk model.
"""


FEATURE_NAMES = [
    "architecture_score",
    "test_coverage_score",
    "documentation_score",
    "security_score",
    "complexity_score",
    "dependency_score",
    "git_activity_score",
    "test_to_source_ratio",
    "contributor_concentration",
    "days_since_last_commit",
    "high_complexity_function_count",
    "very_high_complexity_function_count",
    "max_function_complexity",
    "dependency_count",
    "source_file_count",
    "test_file_count",
    "total_lines",
    "commit_frequency_per_month",
    "internal_coupling_ratio",
]


def _float(metrics, key, default=0.0):
    try:
        val = metrics.get(key, default)
        return float(val)
    except (TypeError, ValueError):
        try:
            return float(default)
        except (TypeError, ValueError):
            return 0.0


def _int(metrics, key, default=0):
    try:
        val = metrics.get(key, default)
        return float(int(val))
    except (TypeError, ValueError):
        try:
            return float(int(default))
        except (TypeError, ValueError):
            return 0.0


def build_features(metrics, scores=None):
    """
    Build the ML feature vector from analyzer metrics.

    Args:
        metrics: Combined metrics produced by the existing analyzers.
        scores: Optional deterministic health scores from risk_engine.

    Returns:
        Dictionary containing feature names and numeric values.
    """

    scores = scores or {}

    features = {
        "architecture_score": _float(
            scores,
            "architecture",
            metrics.get("architecture_score", 0),
        ),

        "test_coverage_score": _float(
            scores,
            "test_coverage",
            0,
        ),

        "documentation_score": _float(
            scores,
            "documentation",
            metrics.get("documentation_score", 0),
        ),

        "security_score": _float(
            scores,
            "security",
            metrics.get("security_score", 0),
        ),

        "complexity_score": _float(
            scores,
            "code_complexity",
            metrics.get("complexity_score", 0),
        ),

        "dependency_score": _float(
            scores,
            "dependency",
            metrics.get("dependency_risk_score", 0),
        ),

        "git_activity_score": _float(
            scores,
            "git_activity",
            0,
        ),

        "test_to_source_ratio": _float(
            metrics,
            "test_to_source_ratio",
        ),

        "contributor_concentration": _float(
            metrics,
            "contributor_concentration",
        ),

        "days_since_last_commit": _int(
            metrics,
            "days_since_last_commit",
        ),

        "high_complexity_function_count": _int(
            metrics,
            "high_complexity_function_count",
        ),

        "very_high_complexity_function_count": _int(
            metrics,
            "very_high_complexity_function_count",
        ),

        "max_function_complexity": _int(
            metrics,
            "max_function_complexity",
        ),

        "dependency_count": _int(
            metrics,
            "dependency_count",
        ),

        "source_file_count": _int(
            metrics,
            "source_file_count",
        ),

        "test_file_count": _int(
            metrics,
            "test_files_detected",
        ),

        "total_lines": _int(
            metrics,
            "total_lines",
        ),

        "commit_frequency_per_month": _float(
            metrics,
            "commit_frequency_per_month",
        ),

        "internal_coupling_ratio": _float(
            metrics,
            "internal_coupling_ratio",
        ),
    }

    return features


def feature_vector(features):
    """
    Return features in a stable order for ML inference.
    """

    return [
        float(features[name])
        for name in FEATURE_NAMES
    ]


def build_ml_input(metrics, scores=None):
    """
    Convenience function for ML inference.

    Returns both the named features and ordered vector.
    """

    features = build_features(
        metrics,
        scores,
    )

    return {
        "features": features,
        "feature_names": FEATURE_NAMES,
        "vector": feature_vector(features),
    }
