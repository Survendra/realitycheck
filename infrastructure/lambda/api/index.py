import json
import os
import uuid
from datetime import datetime, timezone
from decimal import Decimal

import boto3


dynamodb = boto3.resource("dynamodb")

repositories_table = dynamodb.Table(
    os.environ["REPOSITORIES_TABLE"]
)

analyses_table = dynamodb.Table(
    os.environ["ANALYSES_TABLE"]
)

findings_table = dynamodb.Table(
    os.environ["FINDINGS_TABLE"]
)

sqs = boto3.client("sqs")

ANALYSIS_QUEUE_URL = os.environ["ANALYSIS_QUEUE_URL"]


def json_serializer(value):
    if isinstance(value, Decimal):
        if value % 1 == 0:
            return int(value)
        return float(value)

    raise TypeError(
        f"Object of type {type(value).__name__} "
        "is not JSON serializable"
    )


def response(status_code, body):
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type,Authorization",
            "Access-Control-Allow-Methods": (
                "GET,POST,OPTIONS"
            ),
        },
        "body": json.dumps(
            body,
            default=json_serializer
        ),
    }


def parse_body(event):
    body = event.get("body")

    if not body:
        return {}

    if isinstance(body, dict):
        return body

    try:
        return json.loads(body)
    except json.JSONDecodeError:
        return {}


def get_path(event):
    return event.get("rawPath") or event.get("path") or "/"


def get_method(event):
    return (
        event.get("requestContext", {})
        .get("http", {})
        .get("method")
        or event.get("httpMethod")
        or "GET"
    ).upper()


def handler(event, context):
    method = get_method(event)
    path = get_path(event)

    print(
        f"API request: {method} {path}"
    )

    if method == "OPTIONS":
        return response(200, {"message": "OK"})

    # ---------------------------------------------------------
    # Health
    # ---------------------------------------------------------

    if method == "GET" and path == "/health":
        return response(
            200,
            {
                "service": "RealityCheck",
                "status": "healthy",
            },
        )

    # ---------------------------------------------------------
    # Repositories
    # ---------------------------------------------------------

    if method == "POST" and path == "/repositories":
        try:
            body = parse_body(event)

            repository_url = body.get(
                "repository_url"
            )

            if not repository_url:
                return response(
                    400,
                    {
                        "error": (
                            "repository_url is required"
                        )
                    },
                )

            repository_name = body.get(
                "repository_name"
            )

            owner = body.get(
                "owner"
            )

            if not repository_name or not owner:
                parts = repository_url.rstrip(
                    "/"
                ).split("/")

                if len(parts) >= 2:
                    owner = owner or parts[-2]
                    repository_name = (
                        repository_name
                        or parts[-1]
                    )

            repository_id = str(uuid.uuid4())

            repository = {
                "repository_id": repository_id,
                "repository_url": repository_url,
                "repository_name": (
                    repository_name
                    or ""
                ),
                "owner": owner or "",
                "created_at": datetime.now(
                    timezone.utc
                ).isoformat(),
            }

            repositories_table.put_item(
                Item=repository
            )

            return response(
                201,
                {
                    "message": (
                        "Repository registered "
                        "successfully"
                    ),
                    "repository": repository,
                },
            )

        except Exception as error:
            print(
                f"Repository creation error: {error}"
            )

            return response(
                500,
                {
                    "error": "Internal server error"
                },
            )

    if method == "GET" and path == "/repositories":
        try:
            result = repositories_table.scan()

            return response(
                200,
                {
                    "repositories": result.get(
                        "Items",
                        []
                    )
                },
            )

        except Exception as error:
            print(
                f"Repository lookup error: {error}"
            )

            return response(
                500,
                {
                    "error": "Internal server error"
                },
            )

    # ---------------------------------------------------------
    # Create Analysis
    # ---------------------------------------------------------

    if method == "POST" and path == "/analyses":
        try:
            body = parse_body(event)

            repository_id = body.get(
                "repository_id"
            )

            if not repository_id:
                return response(
                    400,
                    {
                        "error": (
                            "repository_id is required"
                        )
                    },
                )

            repository_result = (
                repositories_table.get_item(
                    Key={
                        "repository_id":
                            repository_id
                    }
                )
            )

            repository = repository_result.get(
                "Item"
            )

            if not repository:
                return response(
                    404,
                    {
                        "error": (
                            "Repository not found"
                        )
                    },
                )

            analysis_id = str(uuid.uuid4())

            analysis = {
                "analysis_id": analysis_id,
                "repository_id": repository_id,
                "status": "QUEUED",
                "created_at": datetime.now(
                    timezone.utc
                ).isoformat(),
            }

            analyses_table.put_item(
                Item=analysis
            )

            sqs.send_message(
                QueueUrl=ANALYSIS_QUEUE_URL,
                MessageBody=json.dumps(
                    {
                        "analysis_id":
                            analysis_id,
                        "repository_id":
                            repository_id,
                        "repository_url":
                            repository[
                                "repository_url"
                            ],
                    }
                ),
            )

            return response(
                202,
                {
                    "message": (
                        "Analysis queued "
                        "successfully"
                    ),
                    "analysis": analysis,
                },
            )

        except Exception as error:
            print(
                f"Analysis creation error: {error}"
            )

            return response(
                500,
                {
                    "error": "Internal server error"
                },
            )

    # ---------------------------------------------------------
    # List Analyses
    # ---------------------------------------------------------

    if method == "GET" and path == "/analyses":
        try:
            result = analyses_table.scan()

            analyses = result.get(
                "Items",
                []
            )

            analyses.sort(
                key=lambda item: item.get(
                    "created_at",
                    ""
                ),
                reverse=True,
            )

            return response(
                200,
                {
                    "analyses": analyses
                },
            )

        except Exception as error:
            print(
                f"Analysis list error: {error}"
            )

            return response(
                500,
                {
                    "error": "Internal server error"
                },
            )

    # ---------------------------------------------------------
    # Analysis Findings
    # IMPORTANT: this must come before
    # /analyses/{analysis_id}
    # ---------------------------------------------------------

    if (
        method == "GET"
        and path.startswith("/analyses/")
        and path.endswith("/findings")
    ):
        try:
            parts = path.strip(
                "/"
            ).split("/")

            if len(parts) != 3:
                return response(
                    400,
                    {
                        "error": (
                            "Invalid findings path"
                        )
                    },
                )

            analysis_id = parts[1]

            result = findings_table.scan(
                FilterExpression=(
                    "analysis_id = :analysis_id"
                ),
                ExpressionAttributeValues={
                    ":analysis_id":
                        analysis_id
                },
            )

            findings = result.get(
                "Items",
                []
            )

            findings.sort(
                key=lambda item: (
                    item.get(
                        "severity",
                        ""
                    ),
                    item.get(
                        "category",
                        ""
                    ),
                )
            )

            return response(
                200,
                {
                    "analysis_id":
                        analysis_id,
                    "finding_count":
                        len(findings),
                    "findings":
                        findings,
                },
            )

        except Exception as error:
            print(
                f"Findings lookup error: {error}"
            )

            return response(
                500,
                {
                    "error": "Internal server error"
                },
            )

    # ---------------------------------------------------------
    # Get Single Analysis
    # ---------------------------------------------------------

    if (
        method == "GET"
        and path.startswith("/analyses/")
    ):
        try:
            parts = path.strip(
                "/"
            ).split("/")

            if len(parts) != 2:
                return response(
                    400,
                    {
                        "error": (
                            "Invalid analysis path"
                        )
                    },
                )

            analysis_id = parts[1]

            result = analyses_table.get_item(
                Key={
                    "analysis_id":
                        analysis_id
                }
            )

            analysis = result.get(
                "Item"
            )

            if not analysis:
                return response(
                    404,
                    {
                        "error":
                            "Analysis not found"
                    },
                )

            return response(
                200,
                {
                    "analysis":
                        analysis
                },
            )

        except Exception as error:
            print(
                f"Analysis lookup error: {error}"
            )

            return response(
                500,
                {
                    "error":
                        "Internal server error"
                },
            )

    # ---------------------------------------------------------
    # Not Found
    # ---------------------------------------------------------

    return response(
        404,
        {
            "error": "Route not found"
        },
    )
