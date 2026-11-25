import re

from decimal import Decimal


DOCUMENTATION_FILES = {
    "README",
    "README.md",
    "README.txt",
    "README.rst",
    "CONTRIBUTING.md",
    "CHANGELOG.md",
    "LICENSE",
    "SECURITY.md",
}


def is_documentation_file(
    path
):

    filename = path.split(
        "/"
    )[-1]

    if filename in (
        DOCUMENTATION_FILES
    ):
        return True

    lower_path = path.lower()

    return (
        lower_path.endswith(
            ".md"
        )
        or lower_path.endswith(
            ".rst"
        )
        or lower_path.endswith(
            ".txt"
        )
    )


def analyze_readme_quality(
    content
):

    lower = content.lower()

    sections = {
        "installation":
            bool(
                re.search(
                    r"#{1,6}\s*installation",
                    lower,
                )
            ),

        "usage":
            bool(
                re.search(
                    r"#{1,6}\s*usage",
                    lower,
                )
            ),

        "example":
            (
                "example"
                in lower
            ),

        "configuration":
            (
                "configuration"
                in lower
            ),

        "testing":
            (
                "test"
                in lower
            ),

        "architecture":
            (
                "architecture"
                in lower
            ),

        "api":
            (
                "api"
                in lower
            ),
    }

    section_count = sum(
        sections.values()
    )

    quality_score = min(
        100,
        30
        + section_count * 10
    )

    return {
        "readme_quality_score":
            quality_score,

        "readme_sections":
            sections,
    }


def analyze_documentation(
    tree,
    source_files
):

    documentation_files = []

    for item in tree:

        if item.get(
            "type"
        ) != "blob":
            continue

        path = item.get(
            "path",
            ""
        )

        if is_documentation_file(
            path
        ):

            documentation_files.append(
                path
            )

    readme_files = [
        path
        for path in documentation_files
        if path.lower()
        .split("/")[-1]
        .startswith(
            "readme"
        )
    ]

    markdown_files = [
        path
        for path in documentation_files
        if path.lower()
        .endswith(
            ".md"
        )
    ]

    source_file_count = len(
        source_files
    )

    documentation_file_count = len(
        documentation_files
    )

    if source_file_count:

        documentation_to_source_ratio = (
            documentation_file_count
            / source_file_count
            * 100
        )

    else:

        documentation_to_source_ratio = 0

    has_readme = bool(
        readme_files
    )

    has_contributing = any(
        path.lower()
        .split("/")[-1]
        == "contributing.md"
        for path
        in documentation_files
    )

    has_security_documentation = any(
        path.lower()
        .split("/")[-1]
        == "security.md"
        for path
        in documentation_files
    )

    has_changelog = any(
        path.lower()
        .split("/")[-1]
        == "changelog.md"
        for path
        in documentation_files
    )

    structural_score = 0

    if has_readme:
        structural_score += 40

    if has_contributing:
        structural_score += 10

    if has_security_documentation:
        structural_score += 10

    if has_changelog:
        structural_score += 10

    if len(
        markdown_files
    ) >= 2:
        structural_score += 10

    structural_score = min(
        structural_score,
        100
    )

    readme_quality_score = 0
    readme_sections = {}

    if readme_files:

        readme_path = (
            readme_files[0]
        )

        matching_source = None

        for item in source_files:

            if item.get(
                "path"
            ) == readme_path:

                matching_source = item
                break

        # README is normally not included
        # in source_files, so fetch quality
        # through a lightweight fallback.
        #
        # If content is unavailable,
        # structural scoring still applies.

        if matching_source:

            quality_result = (
                analyze_readme_quality(
                    matching_source.get(
                        "content",
                        ""
                    )
                )
            )

            readme_quality_score = (
                quality_result[
                    "readme_quality_score"
                ]
            )

            readme_sections = (
                quality_result[
                    "readme_sections"
                ]
            )

    if readme_quality_score == 0:

        if has_readme:
            readme_quality_score = 50
        else:
            readme_quality_score = 0

    documentation_score = (
        structural_score * 0.6
        + readme_quality_score * 0.4
    )

    documentation_score = min(
        100,
        max(
            0,
            round(
                documentation_score,
                2
            )
        )
    )

    metrics = {
        "documentation_score":
            Decimal(
                str(
                    documentation_score
                )
            ),

        "documentation_file_count":
            documentation_file_count,

        "markdown_file_count":
            len(
                markdown_files
            ),

        "readme_present":
            has_readme,

        "contributing_present":
            has_contributing,

        "security_documentation_present":
            has_security_documentation,

        "changelog_present":
            has_changelog,

        "documentation_to_source_ratio":
            Decimal(
                str(
                    round(
                        documentation_to_source_ratio,
                        2
                    )
                )
            ),

        "readme_quality_score":
            Decimal(
                str(
                    readme_quality_score
                )
            ),

        "readme_sections":
            readme_sections,
    }

    return {
        "metrics":
            metrics,

        "documentation_files":
            documentation_files,
    }
