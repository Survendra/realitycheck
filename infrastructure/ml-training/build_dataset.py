import csv
import json
import os

import boto3


TABLE_NAME = os.environ.get(
    "ANALYSES_TABLE",
    "InfrastructureStack-AnalysesTableEF1B1690-18V8KEB72PDZY",
)

OUTPUT_FILE = "training_dataset.csv"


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


dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table(TABLE_NAME)


def scan_completed_analyses():

    items = []

    response = table.scan()

    items.extend(
        response.get("Items", [])
    )

    while "LastEvaluatedKey" in response:

        response = table.scan(
            ExclusiveStartKey=
                response["LastEvaluatedKey"]
        )

        items.extend(
            response.get("Items", [])
        )

    return [
        item
        for item in items
        if item.get("status") == "COMPLETED"
    ]


def select_latest_per_repository(analyses):

    latest = {}

    for analysis in analyses:

        repository_id = analysis.get(
            "repository_id"
        )

        if not repository_id:
            continue

        created_at = analysis.get(
            "created_at",
            ""
        )

        current = latest.get(
            repository_id
        )

        if (
            current is None
            or created_at > current.get(
                "created_at",
                ""
            )
        ):
            latest[repository_id] = analysis

    return list(latest.values())


def extract_row(analysis):

    metrics = analysis.get(
        "metrics",
        {}
    )

    health = analysis.get(
        "health",
        {}
    )

    features = metrics.get(
        "ml_features",
        {}
    )

    if not features:
        return None

    risk_level = health.get(
        "risk_level"
    )

    if risk_level not in {
        "LOW",
        "MEDIUM",
        "HIGH",
        "CRITICAL",
    }:
        return None

    row = {
        "analysis_id":
            analysis.get("analysis_id"),

        "repository_id":
            analysis.get("repository_id"),

        "maintenance_risk":
            risk_level,
    }

    for feature in FEATURE_NAMES:

        row[feature] = features.get(
            feature,
            0
        )

    return row


def build_dataset():

    analyses = (
        scan_completed_analyses()
    )

    print(
        f"Completed analyses found: "
        f"{len(analyses)}"
    )

    unique_analyses = (
        select_latest_per_repository(
            analyses
        )
    )

    print(
        f"Distinct repositories used: "
        f"{len(unique_analyses)}"
    )

    rows = []

    for analysis in unique_analyses:

        row = extract_row(
            analysis
        )

        if row:
            rows.append(row)

    if not rows:

        print(
            "No usable completed analyses found."
        )

        return

    fieldnames = [
        "analysis_id",
        "repository_id",
        *FEATURE_NAMES,
        "maintenance_risk",
    ]

    with open(
        OUTPUT_FILE,
        "w",
        newline=""
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=fieldnames
        )

        writer.writeheader()
        writer.writerows(rows)

    print(
        f"Dataset created: "
        f"{OUTPUT_FILE}"
    )

    print(
        f"Training samples: "
        f"{len(rows)}"
    )

    distribution = {}

    for row in rows:

        label = row[
            "maintenance_risk"
        ]

        distribution[label] = (
            distribution.get(
                label,
                0
            ) + 1
        )

    print(
        "Risk distribution:"
    )

    print(
        json.dumps(
            distribution,
            indent=2
        )
    )


if __name__ == "__main__":

    build_dataset()
