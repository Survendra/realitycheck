from decimal import Decimal


def clamp_score(
    score
):

    return max(
        0,
        min(
            100,
            round(
                float(score),
                2
            )
        )
    )


def calculate_test_score(
    metrics
):

    ratio = float(
        metrics.get(
            "test_to_source_ratio",
            0
        )
    )

    assertions_per_test = float(
        metrics.get(
            "assertions_per_test",
            0
        )
    )

    test_functions = int(
        metrics.get(
            "test_function_count",
            0
        )
    )

    score = 0

    if ratio >= 30:
        score = 80

    elif ratio >= 20:
        score = 70

    elif ratio >= 10:
        score = 60

    elif ratio >= 5:
        score = 45

    elif ratio > 0:
        score = 25

    if test_functions == 0:
        score = 0

    elif assertions_per_test >= 3:
        score += 10

    elif assertions_per_test >= 1:
        score += 5

    return clamp_score(
        score
    )


def calculate_complexity_score(
    metrics
):

    return clamp_score(
        metrics.get(
            "complexity_score",
            0
        )
    )


def calculate_dependency_score(
    metrics
):

    return clamp_score(
        metrics.get(
            "dependency_risk_score",
            0
        )
    )


def calculate_git_score(
    metrics
):

    days_inactive = int(
        metrics.get(
            "days_since_last_commit",
            0
        )
    )

    concentration = float(
        metrics.get(
            "contributor_concentration",
            0
        )
    )

    recent_90 = int(
        metrics.get(
            "recent_commit_count_90d",
            0
        )
    )

    score = 100

    if days_inactive > 180:
        score -= 40

    elif days_inactive > 90:
        score -= 25

    elif days_inactive > 30:
        score -= 10

    if concentration >= 90:
        score -= 20

    elif concentration >= 75:
        score -= 10

    if recent_90 == 0:
        score -= 10

    return clamp_score(
        score
    )


def calculate_architecture_score(
    metrics
):

    return clamp_score(
        metrics.get(
            "architecture_score",
            0
        )
    )


def calculate_documentation_score(
    metrics
):

    return clamp_score(
        metrics.get(
            "documentation_score",
            0
        )
    )


def calculate_security_score(
    metrics
):

    return clamp_score(
        metrics.get(
            "security_score",
            0
        )
    )


def build_hotspots(
    metrics
):

    hotspots = []

    very_high_complexity = int(
        metrics.get(
            "very_high_complexity_function_count",
            0
        )
    )

    if very_high_complexity > 0:

        hotspots.append({
            "category":
                "Code Complexity",

            "severity":
                "HIGH",

            "reason": (
                f"{very_high_complexity} "
                "very high complexity "
                "functions detected"
            ),
        })

    circular_dependencies = int(
        metrics.get(
            "circular_dependency_count",
            0
        )
    )

    if circular_dependencies > 0:

        hotspots.append({
            "category":
                "Architecture",

            "severity":
                "HIGH",

            "reason": (
                f"{circular_dependencies} "
                "circular dependencies detected"
            ),
        })

    highly_coupled_modules = int(
        metrics.get(
            "highly_coupled_module_count",
            0
        )
    )

    if highly_coupled_modules > 0:

        hotspots.append({
            "category":
                "Architecture",

            "severity":
                "MEDIUM",

            "reason": (
                f"{highly_coupled_modules} "
                "highly coupled modules detected"
            ),
        })

    days_inactive = int(
        metrics.get(
            "days_since_last_commit",
            0
        )
    )

    if days_inactive > 90:

        hotspots.append({
            "category":
                "Git Activity",

            "severity":
                "HIGH",

            "reason": (
                f"No commit activity for "
                f"{days_inactive} days"
            ),
        })

    concentration = float(
        metrics.get(
            "contributor_concentration",
            0
        )
    )

    if concentration >= 90:

        hotspots.append({
            "category":
                "Ownership Risk",

            "severity":
                "MEDIUM",

            "reason": (
                f"{concentration}% "
                "contributor concentration"
            ),
        })

    documentation_score = float(
        metrics.get(
            "documentation_score",
            0
        )
    )

    if documentation_score < 60:

        hotspots.append({
            "category":
                "Documentation",

            "severity":
                "MEDIUM",

            "reason":
                "Repository documentation quality "
                "is below the desired level",
        })

    security_score = float(
        metrics.get(
            "security_score",
            100
        )
    )

    if security_score < 80:

        hotspots.append({
            "category":
                "Security",

            "severity":
                "HIGH",

            "reason":
                "Security analysis detected "
                "elevated risk",
        })

    dependency_score = float(
        metrics.get(
            "dependency_risk_score",
            100
        )
    )

    if dependency_score < 80:

        hotspots.append({
            "category":
                "Dependency Risk",

            "severity":
                "MEDIUM",

            "reason":
                "Dependency configuration "
                "requires review",
        })

    return hotspots


def build_recommendations(
    metrics
):

    recommendations = []

    if int(
        metrics.get(
            "very_high_complexity_function_count",
            0
        )
    ) > 0:

        recommendations.append(
            "Refactor high-complexity functions."
        )

    if float(
        metrics.get(
            "test_to_source_ratio",
            0
        )
    ) < 10:

        recommendations.append(
            "Increase automated test coverage."
        )

    if int(
        metrics.get(
            "test_function_count",
            0
        )
    ) == 0:

        recommendations.append(
            "Add automated tests for core functionality."
        )

    if int(
        metrics.get(
            "circular_dependency_count",
            0
        )
    ) > 0:

        recommendations.append(
            "Break circular dependencies between modules."
        )

    if int(
        metrics.get(
            "highly_coupled_module_count",
            0
        )
    ) > 0:

        recommendations.append(
            "Reduce coupling between highly dependent modules."
        )

    if float(
        metrics.get(
            "documentation_score",
            0
        )
    ) < 60:

        recommendations.append(
            "Improve repository documentation."
        )

    if int(
        metrics.get(
            "days_since_last_commit",
            0
        )
    ) > 90:

        recommendations.append(
            "Review repository maintenance activity."
        )

    if float(
        metrics.get(
            "contributor_concentration",
            0
        )
    ) >= 90:

        recommendations.append(
            "Reduce ownership concentration by "
            "increasing contributor distribution."
        )

    if float(
        metrics.get(
            "security_score",
            100
        )
    ) < 80:

        recommendations.append(
            "Address identified security findings."
        )

    if float(
        metrics.get(
            "dependency_risk_score",
            100
        )
    ) < 80:

        recommendations.append(
            "Review dependency versions and lock-file configuration."
        )

    return recommendations


def calculate_health_score(
    metrics
):

    scores = {
        "architecture":
            calculate_architecture_score(
                metrics
            ),

        "test_coverage":
            calculate_test_score(
                metrics
            ),

        "documentation":
            calculate_documentation_score(
                metrics
            ),

        "security":
            calculate_security_score(
                metrics
            ),

        "code_complexity":
            calculate_complexity_score(
                metrics
            ),

        "dependency":
            calculate_dependency_score(
                metrics
            ),

        "git_activity":
            calculate_git_score(
                metrics
            ),
    }

    overall_score = clamp_score(
        (
            scores[
                "architecture"
            ] * 0.10

            + scores[
                "test_coverage"
            ] * 0.15

            + scores[
                "documentation"
            ] * 0.10

            + scores[
                "security"
            ] * 0.20

            + scores[
                "code_complexity"
            ] * 0.20

            + scores[
                "dependency"
            ] * 0.10

            + scores[
                "git_activity"
            ] * 0.15
        )
    )

    if overall_score >= 80:

        risk_level = "LOW"

    elif overall_score >= 60:

        risk_level = "MEDIUM"

    elif overall_score >= 40:

        risk_level = "HIGH"

    else:

        risk_level = "CRITICAL"

    return {
        "scores":
            scores,

        "overall_score":
            Decimal(
                str(
                    overall_score
                )
            ),

        "risk_level":
            risk_level,

        "hotspots":
            build_hotspots(
                metrics
            ),

        "recommendations":
            build_recommendations(
                metrics
            ),
    }
