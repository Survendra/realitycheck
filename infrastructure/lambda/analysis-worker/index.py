import json
import os
import uuid

from decimal import Decimal

import boto3

from github_scanner import analyze_repository
from code_analyzer import analyze_code
from test_analyzer import analyze_tests
from dependency_analyzer import analyze_dependencies
from security_analyzer import analyze_security
from documentation_analyzer import analyze_documentation
from complexity_analyzer import analyze_complexity
from architecture_analyzer import analyze_architecture
from risk_engine import calculate_health_score

from ml.feature_engine import build_ml_input
from ml.risk_predictor import predict


dynamodb = boto3.resource("dynamodb")

ANALYSES_TABLE = dynamodb.Table(
    os.environ["ANALYSES_TABLE"]
)

FINDINGS_TABLE = dynamodb.Table(
    os.environ["FINDINGS_TABLE"]
)


def decimal_to_json(value):
    if isinstance(value, Decimal):
        if value % 1 == 0:
            return int(value)

        return float(value)

    raise TypeError(
        f"Object of type "
        f"{type(value).__name__} "
        f"is not JSON serializable"
    )


def convert_floats_to_decimal(value):
    if isinstance(value, float):
        return Decimal(str(value))

    if isinstance(value, dict):
        return {
            key: convert_floats_to_decimal(item)
            for key, item in value.items()
        }

    if isinstance(value, list):
        return [
            convert_floats_to_decimal(item)
            for item in value
        ]

    return value


def save_finding(
    analysis_id,
    category,
    severity,
    title,
    description,
    file_path=None,
    line=None,
    function=None,
    metric=None,
):
    item = {
        "finding_id": str(uuid.uuid4()),
        "analysis_id": analysis_id,
        "category": category,
        "severity": severity,
        "title": title,
        "description": description,
    }

    if file_path:
        item["file"] = file_path

    if line is not None:
        item["line"] = line

    if function:
        item["function"] = function

    if metric is not None:
        item["metric"] = metric

    item = convert_floats_to_decimal(item)

    FINDINGS_TABLE.put_item(
        Item=item
    )


def save_complexity_findings(
    analysis_id,
    complexity_metrics,
):
    findings = complexity_metrics.get(
        "complexity_hotspots",
        []
    )

    for finding in findings:

        complexity = int(
            finding.get(
                "complexity",
                0
            )
        )

        if complexity >= 30:
            severity = "CRITICAL"

        elif complexity >= 20:
            severity = "HIGH"

        else:
            severity = "MEDIUM"

        save_finding(
            analysis_id=analysis_id,
            category="Code Complexity",
            severity=severity,
            title=(
                "High complexity function: "
                f"{finding.get('function')}"
            ),
            description=(
                f"Function has complexity "
                f"{complexity} and nesting "
                f"depth "
                f"{finding.get('nesting_depth', 0)}."
            ),
            file_path=finding.get("path"),
            line=finding.get("line"),
            function=finding.get("function"),
            metric=complexity,
        )


def save_security_findings(
    analysis_id,
    security_findings,
):
    for finding in security_findings:

        save_finding(
            analysis_id=analysis_id,
            category=finding.get(
                "category",
                "Security"
            ),
            severity=finding.get(
                "severity",
                "MEDIUM"
            ),
            title=finding.get(
                "message",
                "Security finding"
            ),
            description=finding.get(
                "message",
                ""
            ),
            file_path=finding.get("file"),
            line=finding.get("line"),
        )


def save_architecture_findings(
    analysis_id,
    architecture_metrics,
):
    highly_coupled = architecture_metrics.get(
        "highly_coupled_modules",
        []
    )

    for module in highly_coupled:

        save_finding(
            analysis_id=analysis_id,
            category="Architecture",
            severity="MEDIUM",
            title=(
                "Highly coupled module: "
                f"{module.get('module')}"
            ),
            description=(
                f"Module depends on "
                f"{module.get('dependency_count', 0)} "
                "internal modules."
            ),
            metric=module.get(
                "dependency_count"
            ),
        )

    cycles = architecture_metrics.get(
        "circular_dependencies",
        []
    )

    for cycle in cycles:

        save_finding(
            analysis_id=analysis_id,
            category="Architecture",
            severity="HIGH",
            title="Circular dependency detected",
            description=cycle,
        )


def save_dependency_findings(
    analysis_id,
    dependency_metrics,
):
    dependency_score = float(
        dependency_metrics.get(
            "dependency_risk_score",
            100
        )
    )

    if dependency_score < 80:

        save_finding(
            analysis_id=analysis_id,
            category="Dependency Risk",
            severity="MEDIUM",
            title="Dependency configuration risk",
            description=(
                "Dependency configuration "
                "requires review because "
                "the calculated dependency "
                "risk score is below 80."
            ),
            metric=dependency_score,
        )


def save_documentation_findings(
    analysis_id,
    documentation_metrics,
):
    documentation_score = float(
        documentation_metrics.get(
            "documentation_score",
            100
        )
    )

    if documentation_score < 60:

        save_finding(
            analysis_id=analysis_id,
            category="Documentation",
            severity="MEDIUM",
            title="Documentation quality is low",
            description=(
                "Repository documentation "
                "coverage or quality is "
                "below the desired level."
            ),
            metric=documentation_score,
        )


def handler(event, context):

    print(
        "Analysis worker started"
    )

    for record in event.get(
        "Records",
        []
    ):

        body = json.loads(
            record["body"]
        )

        analysis_id = body[
            "analysis_id"
        ]

        repository_url = body[
            "repository_url"
        ]

        print(
            f"Starting analysis: "
            f"{analysis_id}"
        )

        try:

            ANALYSES_TABLE.update_item(
                Key={
                    "analysis_id":
                        analysis_id
                },

                UpdateExpression=(
                    "SET #status = :status"
                ),

                ExpressionAttributeNames={
                    "#status":
                        "status"
                },

                ExpressionAttributeValues={
                    ":status":
                        "PROCESSING"
                },
            )

            # ==========================================
            # GitHub Analysis
            # ==========================================

            print(
                "Running GitHub analysis..."
            )

            github_result = (
                analyze_repository(
                    repository_url
                )
            )

            repository = (
                github_result[
                    "repository"
                ]
            )

            git_metrics = (
                github_result[
                    "git_metrics"
                ]
            )

            tree = (
                github_result[
                    "tree"
                ]
            )

            owner = repository[
                "owner"
            ]

            repository_name = (
                repository[
                    "name"
                ]
            )

            # ==========================================
            # Code Analysis
            # ==========================================

            print(
                "Running code analysis..."
            )

            code_result = (
                analyze_code(
                    owner,
                    repository_name,
                    tree,
                )
            )

            source_files = (
                code_result[
                    "source_files"
                ]
            )

            code_metrics = (
                code_result[
                    "metrics"
                ]
            )

            # ==========================================
            # Test Analysis
            # ==========================================

            print(
                "Running test analysis..."
            )

            test_result = (
                analyze_tests(
                    source_files
                )
            )

            test_metrics = (
                test_result[
                    "metrics"
                ]
            )

            # ==========================================
            # Dependency Analysis
            # ==========================================

            print(
                "Running dependency analysis..."
            )

            dependency_result = (
                analyze_dependencies(
                    owner,
                    repository_name,
                    tree,
                )
            )

            dependency_metrics = (
                dependency_result[
                    "metrics"
                ]
            )

            # ==========================================
            # Security Analysis
            # ==========================================

            print(
                "Running security analysis..."
            )

            security_result = (
                analyze_security(
                    source_files
                )
            )

            security_metrics = (
                security_result[
                    "security_metrics"
                ]
            )

            security_findings = (
                security_result.get(
                    "security_findings",
                    []
                )
            )

            # ==========================================
            # Documentation Analysis
            # ==========================================

            print(
                "Running documentation analysis..."
            )

            documentation_result = (
                analyze_documentation(
                    tree,
                    source_files,
                )
            )

            documentation_metrics = (
                documentation_result[
                    "metrics"
                ]
            )

            # ==========================================
            # Complexity Analysis
            # ==========================================

            print(
                "Running complexity analysis..."
            )

            complexity_result = (
                analyze_complexity(
                    source_files
                )
            )

            complexity_metrics = (
                complexity_result[
                    "metrics"
                ]
            )

            # ==========================================
            # Architecture Analysis
            # ==========================================

            print(
                "Running architecture analysis..."
            )

            architecture_result = (
                analyze_architecture(
                    tree,
                    source_files,
                )
            )

            architecture_metrics = (
                architecture_result[
                    "metrics"
                ]
            )

            # ==========================================
            # Combine Metrics
            # ==========================================

            metrics = {}

            metrics.update(
                git_metrics
            )

            metrics.update(
                code_metrics
            )

            metrics.update(
                test_metrics
            )

            metrics.update(
                dependency_metrics
            )

            metrics.update(
                security_metrics
            )

            metrics.update(
                documentation_metrics
            )

            metrics.update(
                complexity_metrics
            )

            metrics.update(
                architecture_metrics
            )

            # ==========================================
            # Deterministic Risk Engine
            # ==========================================

            print(
                "Running risk engine..."
            )

            health_result = (
                calculate_health_score(
                    metrics
                )
            )

            # ==========================================
            # ML Feature Engineering
            # ==========================================

            print(
                "Building ML features..."
            )

            ml_input = build_ml_input(
                metrics,
                health_result.get(
                    "scores",
                    {}
                ),
            )

            metrics[
                "ml_features"
            ] = ml_input[
                "features"
            ]

            metrics[
                "ml_feature_names"
            ] = ml_input[
                "feature_names"
            ]

            metrics[
                "ml_feature_vector"
            ] = ml_input[
                "vector"
            ]

            # ==========================================
            # Lightweight ML Prediction
            # ==========================================

            print(
                "Running ML risk prediction..."
            )

            ml_prediction = predict(
                ml_input[
                    "features"
                ]
            )

            metrics[
                "ml_prediction"
            ] = ml_prediction

            # Store ML prediction in health
            # so the API/dashboard can access it
            # directly from health.

            health_result[
                "ml_prediction"
            ] = ml_prediction

            # ==========================================
            # Convert Metrics for DynamoDB
            # ==========================================

            metrics = (
                convert_floats_to_decimal(
                    metrics
                )
            )

            health_result = (
                convert_floats_to_decimal(
                    health_result
                )
            )

            # ==========================================
            # Save Detailed Findings
            # ==========================================

            print(
                "Saving complexity findings..."
            )

            save_complexity_findings(
                analysis_id,
                complexity_metrics,
            )

            print(
                "Saving security findings..."
            )

            save_security_findings(
                analysis_id,
                security_findings,
            )

            print(
                "Saving architecture findings..."
            )

            save_architecture_findings(
                analysis_id,
                architecture_metrics,
            )

            print(
                "Saving dependency findings..."
            )

            save_dependency_findings(
                analysis_id,
                dependency_metrics,
            )

            print(
                "Saving documentation findings..."
            )

            save_documentation_findings(
                analysis_id,
                documentation_metrics,
            )

            # ==========================================
            # Calculate Finding Count
            # ==========================================

            finding_count = (
                len(
                    complexity_metrics.get(
                        "complexity_hotspots",
                        []
                    )
                )
                + len(
                    security_findings
                )
                + len(
                    architecture_metrics.get(
                        "highly_coupled_modules",
                        []
                    )
                )
                + len(
                    architecture_metrics.get(
                        "circular_dependencies",
                        []
                    )
                )
                + (
                    1
                    if float(
                        dependency_metrics.get(
                            "dependency_risk_score",
                            100
                        )
                    ) < 80
                    else 0
                )
                + (
                    1
                    if float(
                        documentation_metrics.get(
                            "documentation_score",
                            100
                        )
                    ) < 60
                    else 0
                )
            )

            health_result[
                "finding_count"
            ] = finding_count

            health_result = (
                convert_floats_to_decimal(
                    health_result
                )
            )

            # ==========================================
            # Store Completed Analysis
            # ==========================================

            ANALYSES_TABLE.update_item(
                Key={
                    "analysis_id":
                        analysis_id
                },

                UpdateExpression=(
                    "SET "
                    "#status = :status, "
                    "#repository = :repository, "
                    "#metrics = :metrics, "
                    "#health = :health"
                ),

                ExpressionAttributeNames={
                    "#status":
                        "status",

                    "#repository":
                        "repository",

                    "#metrics":
                        "metrics",

                    "#health":
                        "health",
                },

                ExpressionAttributeValues={
                    ":status":
                        "COMPLETED",

                    ":repository":
                        repository,

                    ":metrics":
                        metrics,

                    ":health":
                        health_result,
                },
            )

            print(
                f"Analysis completed: "
                f"{analysis_id}"
            )

        except Exception as error:

            print(
                f"Analysis failed: "
                f"{error}"
            )

            ANALYSES_TABLE.update_item(
                Key={
                    "analysis_id":
                        analysis_id
                },

                UpdateExpression=(
                    "SET "
                    "#status = :status, "
                    "#error = :error"
                ),

                ExpressionAttributeNames={
                    "#status":
                        "status",

                    "#error":
                        "error",
                },

                ExpressionAttributeValues={
                    ":status":
                        "FAILED",

                    ":error":
                        str(error),
                },
            )

    return {
        "statusCode": 200,
        "body": json.dumps(
            {
                "message":
                    "Analysis worker completed"
            }
        ),
    }
