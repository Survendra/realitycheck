import re

from decimal import Decimal


SECRET_PATTERNS = [
    (
        "AWS Access Key",
        "CRITICAL",
        re.compile(
            r"\bAKIA[0-9A-Z]{16}\b"
        ),
    ),

    (
        "AWS Secret Key",
        "CRITICAL",
        re.compile(
            r"(?i)aws(.{0,20})secret(.{0,20})['\"]?[A-Za-z0-9/+=]{30,}"
        ),
    ),

    (
        "Private Key",
        "CRITICAL",
        re.compile(
            r"-----BEGIN "
            r"(RSA|EC|DSA|OPENSSH) "
            r"PRIVATE KEY-----"
        ),
    ),

    (
        "Bearer Token",
        "HIGH",
        re.compile(
            r"(?i)bearer\s+[A-Za-z0-9._\-]+"
        ),
    ),

    (
        "API Key",
        "HIGH",
        re.compile(
            r"(?i)(api[_-]?key|apikey)"
            r"\s*[:=]\s*['\"][^'\"]{12,}['\"]"
        ),
    ),

    (
        "Hardcoded Password",
        "HIGH",
        re.compile(
            r"(?i)(password|passwd|pwd)"
            r"\s*[:=]\s*['\"][^'\"]{4,}['\"]"
        ),
    ),

    (
        "Generic Secret",
        "HIGH",
        re.compile(
            r"(?i)(secret|token)"
            r"\s*[:=]\s*['\"][^'\"]{12,}['\"]"
        ),
    ),
]


DANGEROUS_PATTERNS = [
    (
        "eval()",
        "HIGH",
        re.compile(
            r"\beval\s*\("
        ),
    ),

    (
        "exec()",
        "HIGH",
        re.compile(
            r"\bexec\s*\("
        ),
    ),

    (
        "pickle",
        "HIGH",
        re.compile(
            r"\bpickle\.(load|loads)\s*\("
        ),
    ),

    (
        "Shell Execution",
        "HIGH",
        re.compile(
            r"\bsubprocess\.(run|call|Popen)\s*\("
        ),
    ),

    (
        "JavaScript eval",
        "HIGH",
        re.compile(
            r"\beval\s*\("
        ),
    ),

    (
        "innerHTML",
        "MEDIUM",
        re.compile(
            r"\.innerHTML\s*="
        ),
    ),

    (
        "Insecure HTTP",
        "MEDIUM",
        re.compile(
            r"https?://"
        ),
    ),
]


SEVERITY_PENALTIES = {
    "CRITICAL": 30,
    "HIGH": 15,
    "MEDIUM": 7,
    "LOW": 2,
}


def build_finding(
    path,
    line,
    category,
    severity,
    message
):

    return {
        "category":
            category,

        "severity":
            severity,

        "message":
            message,

        "file":
            path,

        "line":
            line,
    }


def analyze_security(
    files
):

    findings = []

    files_scanned = 0

    for item in files:

        path = item.get(
            "path",
            ""
        )

        content = item.get(
            "content",
            ""
        )

        if not content:
            continue

        files_scanned += 1

        lines = content.splitlines()

        for line_number, line in enumerate(
            lines,
            start=1
        ):

            # Secret detection

            for (
                pattern_name,
                severity,
                pattern,
            ) in SECRET_PATTERNS:

                if pattern.search(
                    line
                ):

                    findings.append(
                        build_finding(
                            path,
                            line_number,
                            "Secret Exposure",
                            severity,
                            (
                                f"Potential "
                                f"{pattern_name} "
                                f"detected."
                            ),
                        )
                    )

            # Dangerous API detection

            for (
                pattern_name,
                severity,
                pattern,
            ) in DANGEROUS_PATTERNS:

                if pattern.search(
                    line
                ):

                    category = (
                        "Dangerous API"
                        if pattern_name
                        != "Insecure HTTP"
                        else "Insecure Transport"
                    )

                    findings.append(
                        build_finding(
                            path,
                            line_number,
                            category,
                            severity,
                            (
                                f"{pattern_name} "
                                f"usage detected."
                            ),
                        )
                    )

    # Remove duplicate findings
    # on the same line/category.

    unique_findings = {}

    for finding in findings:

        key = (
            finding["file"],
            finding["line"],
            finding["category"],
            finding["message"],
        )

        unique_findings[
            key
        ] = finding

    findings = list(
        unique_findings.values()
    )

    critical_count = sum(
        1
        for item in findings
        if item["severity"]
        == "CRITICAL"
    )

    high_count = sum(
        1
        for item in findings
        if item["severity"]
        == "HIGH"
    )

    medium_count = sum(
        1
        for item in findings
        if item["severity"]
        == "MEDIUM"
    )

    low_count = sum(
        1
        for item in findings
        if item["severity"]
        == "LOW"
    )

    penalty = (
        critical_count * 30
        + high_count * 15
        + medium_count * 7
        + low_count * 2
    )

    security_score = max(
        0,
        min(
            100,
            100 - penalty
        )
    )

    security_metrics = {
        "security_score":
            Decimal(
                str(
                    security_score
                )
            ),

        "security_files_scanned":
            files_scanned,

        "security_files_with_findings":
            len(
                set(
                    item["file"]
                    for item in findings
                )
            ),

        "security_finding_count":
            len(findings),

        "critical_security_findings":
            critical_count,

        "high_security_findings":
            high_count,

        "medium_security_findings":
            medium_count,

        "low_security_findings":
            low_count,
    }

    return {
        "security_metrics":
            security_metrics,

        "security_findings":
            findings,
    }
