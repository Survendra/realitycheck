"""Quick smoke-test of the trained model from the training directory."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "lambda", "analysis-worker"))

from ml.risk_predictor import _reload_model, predict

model = _reload_model()
print("model_type:", model["model_type"])
print("version:", model["version"])
print("classes:", model["classes"])
print("features:", len(model["feature_names"]))
print("eval accuracy:", model["evaluation"]["test_accuracy"])
print()

low_features = {
    "architecture_score": 92, "test_coverage_score": 88, "documentation_score": 85,
    "security_score": 94, "complexity_score": 90, "dependency_score": 88,
    "git_activity_score": 95, "test_to_source_ratio": 35, "contributor_concentration": 25,
    "days_since_last_commit": 3, "high_complexity_function_count": 1,
    "very_high_complexity_function_count": 0, "max_function_complexity": 10,
    "dependency_count": 20, "source_file_count": 60, "test_file_count": 40,
    "total_lines": 8000, "commit_frequency_per_month": 20, "internal_coupling_ratio": 0.1,
}
r = predict(low_features)
print("LOW project  ->", r["risk"], "confidence=%s" % r["confidence"])
print("  probs:", r["class_probabilities"])

crit_features = {
    "architecture_score": 20, "test_coverage_score": 5, "documentation_score": 15,
    "security_score": 18, "complexity_score": 22, "dependency_score": 30,
    "git_activity_score": 10, "test_to_source_ratio": 0, "contributor_concentration": 98,
    "days_since_last_commit": 450, "high_complexity_function_count": 25,
    "very_high_complexity_function_count": 10, "max_function_complexity": 65,
    "dependency_count": 120, "source_file_count": 30, "test_file_count": 0,
    "total_lines": 3000, "commit_frequency_per_month": 0.1, "internal_coupling_ratio": 0.8,
}
r = predict(crit_features)
print("CRITICAL project ->", r["risk"], "confidence=%s" % r["confidence"])
print("  probs:", r["class_probabilities"])
