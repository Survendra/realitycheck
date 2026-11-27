"""
risk_predictor.py

Pure-Python ML inference for the RealityCheck risk model.

Supports two model formats stored in risk_model.json:

  v1 — legacy binary logistic regression
       { "model_type": "logistic_regression", "weights": [...], "intercept": float,
         "positive_class": "HIGH", "negative_class": "MEDIUM" }

  v2 — multinomial logistic regression with feature scaling (produced by train_model.py)
       { "model_type": "multinomial_logistic_regression",
         "classes": ["LOW","MEDIUM","HIGH","CRITICAL"],
         "feature_names": [...],
         "feature_means": [...], "feature_stds": [...],
         "class_weights": [[...], ...], "class_intercepts": [...] }

No external dependencies — stdlib only (json, math, os).
"""

import json
import math
import os


MODEL_FILE = os.path.join(os.path.dirname(__file__), "risk_model.json")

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

_model = None


# ---------------------------------------------------------------------------
# Model loading (lazy, module-level cache)
# ---------------------------------------------------------------------------

def load_model(path=None):
    global _model
    if _model is None:
        with open(path or MODEL_FILE, "r") as fh:
            _model = json.load(fh)
    return _model


def _reload_model(path=None):
    """Force a fresh load — used in tests."""
    global _model
    _model = None
    return load_model(path)


# ---------------------------------------------------------------------------
# Math helpers (no numpy)
# ---------------------------------------------------------------------------

def _sigmoid(x):
    if x >= 0:
        return 1.0 / (1.0 + math.exp(-x))
    ex = math.exp(x)
    return ex / (1.0 + ex)


def _softmax(logits):
    """Numerically stable softmax over a list of floats."""
    max_l = max(logits)
    exps = [math.exp(v - max_l) for v in logits]
    total = sum(exps)
    return [e / total for e in exps]


def _dot(weights, values):
    return sum(w * v for w, v in zip(weights, values))


# ---------------------------------------------------------------------------
# Feature vector construction
# ---------------------------------------------------------------------------

def _build_vector(features, model):
    """Return the feature vector in the order expected by the model."""
    names = model.get("feature_names", FEATURE_NAMES)
    return [float(features.get(name, 0.0)) for name in names]


def _scale_vector(raw_vec, model):
    """
    Z-score normalise using the means/stds baked into the model.
    Returns raw_vec unchanged if scaling parameters are absent (v1 models).
    """
    means = model.get("feature_means")
    stds = model.get("feature_stds")
    if not means or not stds:
        return raw_vec
    scaled = []
    for val, mean, std in zip(raw_vec, means, stds):
        scaled.append((val - mean) / std if std > 1e-9 else 0.0)
    return scaled


# ---------------------------------------------------------------------------
# Prediction — v2 multinomial
# ---------------------------------------------------------------------------

def _predict_v2(features, model):
    classes = model["classes"]                    # ["LOW","MEDIUM","HIGH","CRITICAL"]
    raw_vec = _build_vector(features, model)
    scaled_vec = _scale_vector(raw_vec, model)

    logits = [
        model["class_intercepts"][i] + _dot(model["class_weights"][i], scaled_vec)
        for i in range(len(classes))
    ]

    probs = _softmax(logits)
    best_idx = max(range(len(probs)), key=lambda i: probs[i])

    return {
        "risk": classes[best_idx],
        "confidence": round(probs[best_idx], 4),
        "probability": round(probs[best_idx], 4),
        "class_probabilities": {
            cls: round(p, 4) for cls, p in zip(classes, probs)
        },
        "model_version": "2.0",
    }


# ---------------------------------------------------------------------------
# Prediction — v1 binary (legacy fallback)
# ---------------------------------------------------------------------------

def _predict_v1(features, model):
    names = model.get("feature_names", FEATURE_NAMES)
    vec = [float(features.get(name, 0.0)) for name in names]

    score = model["intercept"] + _dot(model["weights"], vec)
    prob = _sigmoid(score)

    if prob >= 0.5:
        risk = model["positive_class"]
        confidence = prob
    else:
        risk = model["negative_class"]
        confidence = 1.0 - prob

    return {
        "risk": risk,
        "confidence": round(confidence, 4),
        "probability": round(prob, 4),
        "model_version": "1.0",
    }


# ---------------------------------------------------------------------------
# Public API — unchanged signature
# ---------------------------------------------------------------------------

def predict(features, model_path=None):
    """
    Predict maintenance risk from a feature dictionary.

    Args:
        features: dict mapping feature names to numeric values.
                  Missing keys default to 0.
        model_path: optional override for the model JSON path (used in tests).

    Returns:
        {
            "risk":        str  — one of LOW / MEDIUM / HIGH / CRITICAL
            "confidence":  float  — probability of the predicted class
            "probability": float  — same as confidence (kept for API compat)
            "class_probabilities": dict  — per-class probabilities (v2 only)
            "model_version": str
        }
    """
    model = _reload_model(model_path) if model_path else load_model()
    model_type = model.get("model_type", "logistic_regression")

    if model_type == "multinomial_logistic_regression":
        return _predict_v2(features, model)
    return _predict_v1(features, model)
