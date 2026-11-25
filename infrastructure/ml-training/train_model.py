import csv
import os
import pickle

from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder


BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DATASET = os.path.join(
    BASE_DIR,
    "training_dataset.csv",
)

MODEL_DIR = os.path.join(
    BASE_DIR,
    "ml-model",
)

MODEL_FILE = os.path.join(
    MODEL_DIR,
    "risk_model.pkl",
)

ENCODER_FILE = os.path.join(
    MODEL_DIR,
    "risk_encoder.pkl",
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


def load_dataset():

    X = []
    y = []

    with open(DATASET, newline="") as file:

        reader = csv.DictReader(file)

        for row in reader:

            X.append([
                float(row[name])
                for name in FEATURE_NAMES
            ])

            y.append(
                row["maintenance_risk"]
            )

    return X, y


def train():

    X, labels = load_dataset()

    if len(X) < 5:
        raise ValueError(
            "At least 5 training samples are required."
        )

    print(
        f"Training samples: {len(X)}"
    )

    print(
        f"Features: {len(FEATURE_NAMES)}"
    )

    encoder = LabelEncoder()

    y = encoder.fit_transform(
        labels
    )

    print(
        "Classes:",
        list(encoder.classes_)
    )

    model = RandomForestClassifier(
        n_estimators=100,
        random_state=42,
        class_weight="balanced",
    )

    model.fit(X, y)

    os.makedirs(
        MODEL_DIR,
        exist_ok=True
    )

    with open(
        MODEL_FILE,
        "wb"
    ) as file:

        pickle.dump(
            model,
            file
        )

    with open(
        ENCODER_FILE,
        "wb"
    ) as file:

        pickle.dump(
            encoder,
            file
        )

    print(
        f"Model saved: {MODEL_FILE}"
    )

    print(
        f"Encoder saved: {ENCODER_FILE}"
    )

    print("\nFeature importance:")

    importance = zip(
        FEATURE_NAMES,
        model.feature_importances_
    )

    for name, value in sorted(
        importance,
        key=lambda x: x[1],
        reverse=True
    ):

        print(
            f"{name}: {value:.4f}"
        )


if __name__ == "__main__":
    train()
