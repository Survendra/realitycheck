"""
train_model.py

Trains a multinomial logistic regression on the generated dataset, evaluates
it, then exports a pure-JSON model artifact that Lambda can load with no
scikit-learn or numpy dependency.

The exported JSON contains:
  - Per-class weight vectors and intercepts (one-vs-rest)
  - Feature mean / std for z-score normalisation (computed on training split)
  - Feature names in stable order
  - Class labels
  - Evaluation metrics (accuracy, per-class F1) stored alongside the model

Usage:
    python train_model.py
    python train_model.py --dataset path/to/training_dataset.csv
    python train_model.py --test-size 0.25 --verbose

The script writes:
    ../lambda/analysis-worker/ml/risk_model.json  (Lambda artifact, updated)
    model_evaluation.json                         (evaluation report)
"""

import argparse
import csv
import json
import math
import os
import sys

try:
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import (
        accuracy_score,
        classification_report,
        confusion_matrix,
    )
    from sklearn.model_selection import cross_val_score, train_test_split
    from sklearn.preprocessing import StandardScaler
except ImportError:
    sys.exit("Install scikit-learn first:  pip install scikit-learn")

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DATASET = os.path.join(HERE, "training_dataset.csv")
LAMBDA_ML_DIR = os.path.join(HERE, "..", "lambda", "analysis-worker", "ml")
MODEL_OUT = os.path.join(LAMBDA_ML_DIR, "risk_model.json")
EVAL_OUT = os.path.join(HERE, "model_evaluation.json")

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

CLASSES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]


# ---------------------------------------------------------------------------
# Data loading
# ---------------------------------------------------------------------------

def load_dataset(path):
    X, y = [], []
    with open(path, newline="") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            try:
                vec = [float(row[f]) for f in FEATURE_NAMES]
            except (KeyError, ValueError) as exc:
                raise ValueError(f"Bad row in dataset: {exc}") from exc
            label = row.get("risk_label") or row.get("maintenance_risk")
            if label not in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}:
                continue
            X.append(vec)
            y.append(label)
    return X, y


# ---------------------------------------------------------------------------
# Model export helpers — pure Python, no sklearn in Lambda
# ---------------------------------------------------------------------------

def _softmax(logits):
    """Numerically stable softmax."""
    max_l = max(logits)
    exps = [math.exp(v - max_l) for v in logits]
    total = sum(exps)
    return [e / total for e in exps]


def export_model(clf, scaler, classes, eval_metrics):
    """
    Serialise the fitted LogisticRegression + StandardScaler into a JSON dict
    that the pure-Python risk_predictor can consume without sklearn.

    The exported format uses one-vs-rest coefficients with softmax scoring:
        raw_score[k] = intercept[k] + sum(coef[k] * z_score(feature))
        probability[k] = softmax(raw_scores)[k]
    """
    # coef_ shape: (n_classes, n_features)
    # intercept_ shape: (n_classes,)
    coef = clf.coef_.tolist()
    intercept = clf.intercept_.tolist()
    means = scaler.mean_.tolist()
    stds = scaler.scale_.tolist()

    # Map model's internal class ordering to our canonical CLASSES order
    model_classes = list(clf.classes_)

    # Build per-canonical-class weight/intercept arrays
    # clf.classes_ may not match CLASSES order
    class_index = {c: i for i, c in enumerate(model_classes)}
    ordered_coef = []
    ordered_intercept = []
    for cls in CLASSES:
        idx = class_index.get(cls)
        if idx is None:
            # Class not seen during training (shouldn't happen with enough data)
            ordered_coef.append([0.0] * len(FEATURE_NAMES))
            ordered_intercept.append(0.0)
        else:
            ordered_coef.append(coef[idx])
            ordered_intercept.append(intercept[idx])

    model = {
        "model_type": "multinomial_logistic_regression",
        "version": "2.0",
        "classes": CLASSES,
        "feature_names": FEATURE_NAMES,
        # Scaling parameters (z-score: z = (x - mean) / std)
        "feature_means": means,
        "feature_stds": stds,
        # One weight vector per class, same order as "classes"
        "class_weights": ordered_coef,
        "class_intercepts": ordered_intercept,
        # Evaluation summary baked in for observability
        "evaluation": eval_metrics,
    }
    return model


# ---------------------------------------------------------------------------
# Main training workflow
# ---------------------------------------------------------------------------

def train(dataset_path, test_size=0.20, verbose=False):
    print(f"\n{'='*60}")
    print("RealityCheck — ML Risk Model Training")
    print(f"{'='*60}")

    # 1. Load data
    print(f"\n[1/6] Loading dataset: {dataset_path}")
    X, y = load_dataset(dataset_path)
    print(f"      Samples: {len(X)}  |  Features: {len(FEATURE_NAMES)}")

    dist = {}
    for label in y:
        dist[label] = dist.get(label, 0) + 1
    print(f"      Class distribution: {dist}")

    if len(X) < 20:
        sys.exit("Need at least 20 samples. Run generate_dataset.py first.")

    # 2. Train/test split (stratified)
    print(f"\n[2/6] Splitting  (test_size={test_size}, stratified)")
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, random_state=42, stratify=y
    )
    print(f"      Train: {len(X_train)}  |  Test: {len(X_test)}")

    # 3. Feature scaling (fit on train only)
    print("\n[3/6] Fitting StandardScaler on training split")
    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_test_s = scaler.transform(X_test)

    # 4. Train logistic regression
    print("\n[4/6] Training LogisticRegression (multinomial, lbfgs)")
    clf = LogisticRegression(
        solver="lbfgs",
        max_iter=1000,
        C=1.0,           # moderate regularisation
        class_weight="balanced",
        random_state=42,
    )
    clf.fit(X_train_s, y_train)

    # 5. Evaluate
    print("\n[5/6] Evaluation")
    y_pred = clf.predict(X_test_s)
    acc = accuracy_score(y_test, y_pred)

    report_dict = classification_report(
        y_test, y_pred, labels=CLASSES, output_dict=True, zero_division=0
    )
    report_str = classification_report(
        y_test, y_pred, labels=CLASSES, zero_division=0
    )

    print(f"\n      Test accuracy: {acc:.4f}")
    print(f"\n{report_str}")

    # 5b. 5-fold cross-validation on full dataset
    X_all_s = scaler.fit_transform(X)   # refit on full data for final model
    cv_scores = cross_val_score(
        LogisticRegression(
            solver="lbfgs",
            max_iter=1000, C=1.0, class_weight="balanced", random_state=42,
        ),
        X_all_s, y, cv=5, scoring="accuracy",
    )
    print(f"      5-fold CV accuracy: {cv_scores.mean():.4f} ± {cv_scores.std():.4f}")

    # Refit final model on full dataset with the refitted scaler
    clf.fit(X_all_s, y)

    if verbose:
        cm = confusion_matrix(y_test, y_pred, labels=CLASSES)
        print("\nConfusion matrix (rows=true, cols=pred):")
        header = "          " + "  ".join(f"{c:8s}" for c in CLASSES)
        print(header)
        for label, row in zip(CLASSES, cm.tolist()):
            print(f"  {label:8s}  " + "  ".join(f"{v:8d}" for v in row))

        print("\nTop-5 features by absolute mean weight across classes:")
        import numpy as np
        mean_abs = np.abs(clf.coef_).mean(axis=0)
        top5 = sorted(zip(FEATURE_NAMES, mean_abs.tolist()), key=lambda x: x[1], reverse=True)[:5]
        for name, weight in top5:
            print(f"  {name:45s}  {weight:.4f}")

    eval_metrics = {
        "test_accuracy": round(acc, 4),
        "cv_accuracy_mean": round(float(cv_scores.mean()), 4),
        "cv_accuracy_std": round(float(cv_scores.std()), 4),
        "n_train": len(X_train),
        "n_test": len(X_test),
        "per_class": {
            cls: {
                "precision": round(report_dict.get(cls, {}).get("precision", 0), 4),
                "recall":    round(report_dict.get(cls, {}).get("recall", 0), 4),
                "f1_score":  round(report_dict.get(cls, {}).get("f1-score", 0), 4),
            }
            for cls in CLASSES
        },
    }

    # 6. Export
    print("\n[6/6] Exporting model")
    model = export_model(clf, scaler, CLASSES, eval_metrics)

    os.makedirs(LAMBDA_ML_DIR, exist_ok=True)
    with open(MODEL_OUT, "w") as fh:
        json.dump(model, fh, indent=2)
    print(f"      Lambda artifact: {MODEL_OUT}")

    with open(EVAL_OUT, "w") as fh:
        json.dump(eval_metrics, fh, indent=2)
    print(f"      Evaluation report: {EVAL_OUT}")

    print(f"\n{'='*60}")
    print(f"  Test accuracy  : {acc:.4f}")
    print(f"  CV accuracy    : {cv_scores.mean():.4f} ± {cv_scores.std():.4f}")
    print(f"{'='*60}\n")

    if acc < 0.60:
        print("WARNING: accuracy below 0.60. Consider adding more samples or tuning.")

    return eval_metrics


def main():
    parser = argparse.ArgumentParser(description="Train RealityCheck risk model")
    parser.add_argument("--dataset", default=DEFAULT_DATASET)
    parser.add_argument("--test-size", type=float, default=0.20)
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()

    if not os.path.exists(args.dataset):
        print(f"Dataset not found at {args.dataset}")
        print("Run:  python generate_dataset.py")
        sys.exit(1)

    train(args.dataset, test_size=args.test_size, verbose=args.verbose)


if __name__ == "__main__":
    main()
