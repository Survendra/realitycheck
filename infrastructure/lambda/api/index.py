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
                    raw_name = parts[-1]
                    if raw_name.endswith(".git"):
                        raw_name = raw_name[:-4]
                    repository_name = (
                        repository_name
                        or raw_name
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
    # GitHub Webhook (PR Monitoring)
    # ---------------------------------------------------------

    if method == "POST" and path == "/webhooks/github":
        try:
            headers = {
                k.lower(): v
                for k, v in (event.get("headers") or {}).items()
            }
            gh_event = headers.get("x-github-event", "ping")
            body = parse_body(event)

            if gh_event == "ping":
                return response(200, {"message": "Webhook active"})

            if gh_event == "pull_request":
                action = body.get("action")
                if action not in ("opened", "synchronize", "reopened"):
                    return response(200, {"message": f"Ignored action: {action}"})

                repo_data = body.get("repository") or {}
                pr_data = body.get("pull_request") or {}
                repo_url = repo_data.get("html_url", "")
                pr_number = pr_data.get("number")
                pr_item = {
                    "analysis_id": f"pr-{pr_number}-{str(uuid.uuid4())[:8]}",
                    "type": "PR_EVENT",
                    "repository_url": repo_url,
                    "pr_number": pr_number,
                    "pr_title": pr_data.get("title", ""),
                    "pr_url": pr_data.get("html_url", ""),
                    "author": (body.get("sender") or {}).get("login", ""),
                    "action": action,
                    "status": "QUEUED",
                    "created_at": datetime.now(timezone.utc).isoformat(),
                }
                analyses_table.put_item(Item=pr_item)

                return response(
                    202,
                    {
                        "message": "PR analysis queued",
                        "repository_url": repo_url,
                        "pr_number": pr_number,
                        "action": action,
                        "event": pr_item,
                    },
                )

            return response(200, {"message": f"Ignored event: {gh_event}"})

        except Exception as error:
            print(f"Webhook error: {error}")
            return response(500, {"error": "Internal server error"})

    if method == "GET" and path == "/webhooks/github":
        try:
            result = analyses_table.scan()
            events = [
                item
                for item in result.get("Items", [])
                if item.get("type") == "PR_EVENT"
            ]
            events.sort(
                key=lambda x: x.get("created_at", ""),
                reverse=True,
            )
            return response(200, {"events": events[:20]})
        except Exception as error:
            print(f"Webhook list error: {error}")
            return response(500, {"error": "Internal server error"})

    # ---------------------------------------------------------
    # AI Insights (Amazon Bedrock)
    # ---------------------------------------------------------

    if method == "POST" and path == "/ai-insights":
        try:
            body = parse_body(event)
            health = body.get("health") or {}
            score = health.get("overall_score", 0)
            risk = health.get("risk_level", "UNKNOWN")
            scores = health.get("scores") or {}

            prompt = (
                f"You are a software architecture advisor. Given these repository health metrics: "
                f"overall_score={score}/100, risk_level={risk}, category_scores={json.dumps(scores)}. "
                f"Write exactly 2 concise bullet points (each 1-2 sentences, no markdown bullets or numbering): "
                f"1) Overall maintainability and key weak categories. "
                f"2) Risk assessment and top priority action."
            )

            bedrock = boto3.client("bedrock-runtime")
            res = bedrock.converse(
                modelId="amazon.nova-lite-v1:0",
                messages=[{"role": "user", "content": [{"text": prompt}]}],
                inferenceConfig={"maxTokens": 180, "temperature": 0.3},
            )
            text = res["output"]["message"]["content"][0]["text"].strip()
            lines = [ln.lstrip("-•*0123456789. ").strip() for ln in text.splitlines() if ln.strip()][:2]

            return response(200, {"insights": lines, "model": "amazon.nova-lite-v1:0"})
        except Exception as error:
            print(f"Bedrock error: {error}")
            return response(500, {"error": str(error)})

    # ---------------------------------------------------------
    # Repository Chat (Amazon Bedrock + Guardrails)
    # ---------------------------------------------------------

    if method == "POST" and path == "/chat":
        try:
            body = parse_body(event)
            user_msg = (body.get("message") or "").strip()
            if not user_msg:
                return response(400, {"error": "message is required"})

            repo = body.get("repository") or {}
            health = body.get("health") or {}
            findings = (body.get("findings") or [])[:15]
            history = (body.get("history") or [])[-6:]

            repo_name = f"{repo.get('owner', '')}/{repo.get('repository_name', '')}".strip("/") or repo.get("repository_url", "this repository")
            system_prompt = (
                f"You are RealityCheck Assistant for the repository '{repo_name}'. "
                f"STRICT GUARDRAIL: You must ONLY answer questions about this repository's codebase, "
                f"architecture, security, findings, hotspots, health scores, and suggested code improvements. "
                f"If the user asks any universal, personal, greeting (e.g. 'how are you'), or off-topic question "
                f"unrelated to this repository, politely refuse and reply ONLY with: "
                f"'I can only answer questions about {repo_name}\\'s codebase, security, findings, hotspots, and recommended improvements.'\n\n"
                f"Repository Context:\n"
                f"- Overall Score: {health.get('overall_score', 'N/A')}/100 (Risk: {health.get('risk_level', 'N/A')})\n"
                f"- Category Scores: {json.dumps(health.get('scores') or {})}\n"
                f"- Hotspots: {json.dumps(health.get('hotspots') or [])}\n"
                f"- Recommendations: {json.dumps(health.get('recommendations') or [])}\n"
                f"- Top Findings: {json.dumps(findings)}"
            )

            messages = []
            for h in history:
                role = h.get("role")
                txt = (h.get("text") or "").strip()
                if role in ("user", "assistant") and txt:
                    messages.append({"role": role, "content": [{"text": txt}]})
            messages.append({"role": "user", "content": [{"text": user_msg}]})

            converse_kwargs = {
                "modelId": "amazon.nova-lite-v1:0",
                "system": [{"text": system_prompt}],
                "messages": messages,
                "inferenceConfig": {"maxTokens": 350, "temperature": 0.2},
            }
            guardrail_id = os.environ.get("BEDROCK_GUARDRAIL_ID")
            guardrail_ver = os.environ.get("BEDROCK_GUARDRAIL_VERSION", "DRAFT")
            if guardrail_id:
                converse_kwargs["guardrailConfig"] = {
                    "guardrailIdentifier": guardrail_id,
                    "guardrailVersion": guardrail_ver,
                }

            bedrock = boto3.client("bedrock-runtime")
            res = bedrock.converse(**converse_kwargs)
            reply = res["output"]["message"]["content"][0]["text"].strip()
            return response(200, {"reply": reply})
        except Exception as error:
            print(f"Chat error: {error}")
            return response(500, {"error": str(error)})

    # ---------------------------------------------------------
    # Not Found
    # ---------------------------------------------------------

    return response(
        404,
        {
            "error": "Route not found"
        },
    )
