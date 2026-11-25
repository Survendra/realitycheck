import json
import math
import os


MODEL_FILE = os.path.join(
    os.path.dirname(__file__),
    "risk_model.json",
)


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


def load_model():
    global _model

    if _model is None:
        with open(MODEL_FILE, "r") as file:
            _model = json.load(file)

    return _model


def sigmoid(value):
    if value >= 0:
        z = math.exp(-value)
        return 1.0 / (1.0 + z)

    z = math.exp(value)
    return z / (1.0 + z)


def predict(features):
    model = load_model()

    vector = [
        float(features.get(name, 0))
        for name in FEATURE_NAMES
    ]

    score = model["intercept"]

    for weight, value in zip(model["weights"], vector):
        score += weight * value

    probability = sigmoid(score)

    if probability >= 0.5:
        risk = model["positive_class"]
        confidence = probability
    else:
        risk = model["negative_class"]
        confidence = 1.0 - probability

    return {
        "risk": risk,
        "confidence": round(confidence, 4),
        "probability": round(probability, 4),
    }
