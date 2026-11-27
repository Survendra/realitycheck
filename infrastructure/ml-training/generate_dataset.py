"""
generate_dataset.py

Generates a representative synthetic training dataset for the RealityCheck
risk model.  No DynamoDB or live repository access is required.

Each sample is a repository profile with realistic feature correlations,
labelled LOW / MEDIUM / HIGH / CRITICAL by the same deterministic rules
used in risk_engine.py.  The generator introduces controlled noise so the
model learns to generalise rather than memorise thresholds.

Usage:
    python generate_dataset.py               # writes training_dataset.csv
    python generate_dataset.py --samples 800
"""

import argparse
import csv
import json
import os
import random
import sys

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

OUTPUT_CSV = os.path.join(os.path.dirname(__file__), "training_dataset.csv")
OUTPUT_JSON = os.path.join(os.path.dirname(__file__), "training_dataset_summary.json")


# ---------------------------------------------------------------------------
# Deterministic label — mirrors risk_engine.calculate_health_score weights
# ---------------------------------------------------------------------------

def _clamp(v, lo=0.0, hi=100.0):
    return max(lo, min(hi, float(v)))


def _label_from_features(f):
    """Reproduce the risk_engine weighted score to derive the ground-truth label."""
    score = (
        f["architecture_score"]   * 0.10
        + f["test_coverage_score"]  * 0.15
        + f["documentation_score"]  * 0.10
        + f["security_score"]       * 0.20
        + f["complexity_score"]     * 0.20
        + f["dependency_score"]     * 0.10
        + f["git_activity_score"]   * 0.15
    )
    score = _clamp(score)
    if score >= 80:
        return "LOW"
    if score >= 60:
        return "MEDIUM"
    if score >= 40:
        return "HIGH"
    return "CRITICAL"


# ---------------------------------------------------------------------------
# Profile generators — four archetypes with realistic feature distributions
# ---------------------------------------------------------------------------

def _jitter(value, sigma, lo=0.0, hi=100.0, rng=None):
    """Gaussian noise clamped to [lo, hi]."""
    noise = (rng or random).gauss(0, sigma)
    return _clamp(value + noise, lo, hi)


def _profile_low_risk(rng):
    """Well-maintained, well-tested, recently active repo."""
    base_score = rng.uniform(82, 100)
    sigma = 5
    days = rng.randint(0, 20)
    source_files = rng.randint(20, 200)
    test_ratio = rng.uniform(25, 60)
    return {
        "architecture_score":              _jitter(base_score, sigma, rng=rng),
        "test_coverage_score":             _jitter(base_score, sigma, rng=rng),
        "documentation_score":             _jitter(base_score - 5, sigma, rng=rng),
        "security_score":                  _jitter(base_score, sigma, rng=rng),
        "complexity_score":                _jitter(base_score, sigma, rng=rng),
        "dependency_score":                _jitter(base_score, sigma, rng=rng),
        "git_activity_score":              _jitter(base_score, sigma, rng=rng),
        "test_to_source_ratio":            _clamp(test_ratio, 0, 200),
        "contributor_concentration":       _clamp(rng.uniform(10, 50), 0, 100),
        "days_since_last_commit":          days,
        "high_complexity_function_count":  rng.randint(0, 2),
        "very_high_complexity_function_count": 0,
        "max_function_complexity":         rng.randint(5, 15),
        "dependency_count":                rng.randint(5, 40),
        "source_file_count":               source_files,
        "test_file_count":                 rng.randint(source_files // 3, source_files),
        "total_lines":                     rng.randint(2000, 30000),
        "commit_frequency_per_month":      rng.uniform(8, 40),
        "internal_coupling_ratio":         rng.uniform(0.0, 0.2),
    }


def _profile_medium_risk(rng):
    """Average project — some test gaps, moderate complexity."""
    base_score = rng.uniform(60, 79)
    sigma = 8
    days = rng.randint(10, 60)
    source_files = rng.randint(10, 150)
    test_ratio = rng.uniform(5, 25)
    return {
        "architecture_score":              _jitter(base_score, sigma, rng=rng),
        "test_coverage_score":             _jitter(base_score - 10, sigma, rng=rng),
        "documentation_score":             _jitter(base_score - 10, sigma, rng=rng),
        "security_score":                  _jitter(base_score, sigma, rng=rng),
        "complexity_score":                _jitter(base_score, sigma, rng=rng),
        "dependency_score":                _jitter(base_score + 5, sigma, rng=rng),
        "git_activity_score":              _jitter(base_score, sigma, rng=rng),
        "test_to_source_ratio":            _clamp(test_ratio, 0, 200),
        "contributor_concentration":       _clamp(rng.uniform(40, 75), 0, 100),
        "days_since_last_commit":          days,
        "high_complexity_function_count":  rng.randint(1, 8),
        "very_high_complexity_function_count": rng.randint(0, 2),
        "max_function_complexity":         rng.randint(10, 25),
        "dependency_count":                rng.randint(10, 80),
        "source_file_count":               source_files,
        "test_file_count":                 rng.randint(0, source_files // 2),
        "total_lines":                     rng.randint(1000, 20000),
        "commit_frequency_per_month":      rng.uniform(1, 10),
        "internal_coupling_ratio":         rng.uniform(0.1, 0.4),
    }


def _profile_high_risk(rng):
    """Stale, complex, poorly tested project."""
    base_score = rng.uniform(40, 59)
    sigma = 8
    days = rng.randint(60, 200)
    source_files = rng.randint(10, 100)
    test_ratio = rng.uniform(0, 8)
    return {
        "architecture_score":              _jitter(base_score, sigma, rng=rng),
        "test_coverage_score":             _jitter(base_score - 15, sigma, rng=rng),
        "documentation_score":             _jitter(base_score - 15, sigma, rng=rng),
        "security_score":                  _jitter(base_score, sigma, rng=rng),
        "complexity_score":                _jitter(base_score, sigma, rng=rng),
        "dependency_score":                _jitter(base_score + 5, sigma, rng=rng),
        "git_activity_score":              _jitter(base_score - 10, sigma, rng=rng),
        "test_to_source_ratio":            _clamp(test_ratio, 0, 200),
        "contributor_concentration":       _clamp(rng.uniform(70, 95), 0, 100),
        "days_since_last_commit":          days,
        "high_complexity_function_count":  rng.randint(5, 20),
        "very_high_complexity_function_count": rng.randint(1, 8),
        "max_function_complexity":         rng.randint(20, 50),
        "dependency_count":                rng.randint(20, 120),
        "source_file_count":               source_files,
        "test_file_count":                 rng.randint(0, max(1, source_files // 5)),
        "total_lines":                     rng.randint(500, 15000),
        "commit_frequency_per_month":      rng.uniform(0, 3),
        "internal_coupling_ratio":         rng.uniform(0.3, 0.7),
    }


def _profile_critical_risk(rng):
    """Abandoned, insecure, untested codebase."""
    base_score = rng.uniform(0, 39)
    sigma = 8
    days = rng.randint(180, 730)
    source_files = rng.randint(5, 60)
    return {
        "architecture_score":              _jitter(base_score, sigma, rng=rng),
        "test_coverage_score":             _jitter(base_score - 10, sigma, rng=rng),
        "documentation_score":             _jitter(base_score - 10, sigma, rng=rng),
        "security_score":                  _jitter(base_score, sigma, rng=rng),
        "complexity_score":                _jitter(base_score, sigma, rng=rng),
        "dependency_score":                _jitter(base_score + 5, sigma, rng=rng),
        "git_activity_score":              _jitter(base_score - 15, sigma, rng=rng),
        "test_to_source_ratio":            _clamp(rng.uniform(0, 3), 0, 200),
        "contributor_concentration":       _clamp(rng.uniform(85, 100), 0, 100),
        "days_since_last_commit":          days,
        "high_complexity_function_count":  rng.randint(10, 40),
        "very_high_complexity_function_count": rng.randint(3, 15),
        "max_function_complexity":         rng.randint(30, 80),
        "dependency_count":                rng.randint(30, 200),
        "source_file_count":               source_files,
        "test_file_count":                 0,
        "total_lines":                     rng.randint(200, 8000),
        "commit_frequency_per_month":      rng.uniform(0, 1),
        "internal_coupling_ratio":         rng.uniform(0.5, 1.0),
    }


_PROFILES = {
    "LOW":      _profile_low_risk,
    "MEDIUM":   _profile_medium_risk,
    "HIGH":     _profile_high_risk,
    "CRITICAL": _profile_critical_risk,
}

# Target class balance (roughly equal with slight bias toward MEDIUM/HIGH
# since those are the most common in practice)
_CLASS_WEIGHTS = {
    "LOW":      0.22,
    "MEDIUM":   0.33,
    "HIGH":     0.30,
    "CRITICAL": 0.15,
}


def generate_dataset(n_samples=600, seed=42):
    rng = random.Random(seed)
    rows = []

    # Build sample counts per class from weights
    counts = {}
    allocated = 0
    labels = list(_CLASS_WEIGHTS)
    for label in labels[:-1]:
        counts[label] = round(n_samples * _CLASS_WEIGHTS[label])
        allocated += counts[label]
    counts[labels[-1]] = n_samples - allocated  # remainder to last class

    sample_id = 0
    for label, count in counts.items():
        profile_fn = _PROFILES[label]
        for _ in range(count):
            features = profile_fn(rng)
            # Clamp all score features to [0, 100]
            for key in features:
                if key.endswith("_score"):
                    features[key] = _clamp(features[key])
            # Determine ground-truth label from the weighted score
            # (may differ from the target archetype due to noise — intentional)
            true_label = _label_from_features(features)
            row = {"sample_id": sample_id, **features, "risk_label": true_label}
            rows.append(row)
            sample_id += 1

    rng.shuffle(rows)
    return rows


def write_csv(rows, path):
    fieldnames = ["sample_id"] + FEATURE_NAMES + ["risk_label"]
    with open(path, "w", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def write_summary(rows, path):
    dist = {}
    for row in rows:
        label = row["risk_label"]
        dist[label] = dist.get(label, 0) + 1
    summary = {
        "total_samples": len(rows),
        "class_distribution": dist,
        "features": FEATURE_NAMES,
    }
    with open(path, "w") as fh:
        json.dump(summary, fh, indent=2)
    return summary


def main():
    parser = argparse.ArgumentParser(description="Generate synthetic training dataset")
    parser.add_argument("--samples", type=int, default=600)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--output", default=OUTPUT_CSV)
    args = parser.parse_args()

    print(f"Generating {args.samples} samples (seed={args.seed})…")
    rows = generate_dataset(n_samples=args.samples, seed=args.seed)

    write_csv(rows, args.output)
    summary = write_summary(rows, OUTPUT_JSON)

    print(f"Dataset written to: {args.output}")
    print(f"Class distribution: {summary['class_distribution']}")


if __name__ == "__main__":
    main()
