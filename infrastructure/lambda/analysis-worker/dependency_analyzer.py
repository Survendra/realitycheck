import json
import re
import xml.etree.ElementTree as ET

from decimal import Decimal


DEPENDENCY_FILES = {
    "requirements.txt": "Python",
    "requirements-dev.txt": "Python",
    "pyproject.toml": "Python",
    "Pipfile": "Python",
    "Pipfile.lock": "Python",

    "package.json": "Node.js",
    "package-lock.json": "Node.js",
    "yarn.lock": "Node.js",
    "pnpm-lock.yaml": "Node.js",

    "pom.xml": "Java",
    "build.gradle": "Java",
    "build.gradle.kts": "Java",

    "go.mod": "Go",
    "go.sum": "Go",

    "Cargo.toml": "Rust",
    "Cargo.lock": "Rust",

    "Gemfile": "Ruby",

    "composer.json": "PHP",
    "composer.lock": "PHP",
}


LOCK_FILES = {
    "Pipfile.lock",
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "Cargo.lock",
    "go.sum",
    "composer.lock",
}


def get_filename(path):
    return path.split("/")[-1]


def parse_python_requirements(
    content
):

    dependencies = []

    for line in content.splitlines():

        line = line.strip()

        if (
            not line
            or line.startswith("#")
            or line.startswith("-")
        ):
            continue

        match = re.match(
            r"^([A-Za-z0-9_.-]+)",
            line,
        )

        if match:
            dependencies.append(
                match.group(1)
            )

    return dependencies


def parse_package_json(
    content
):

    try:

        data = json.loads(
            content
        )

    except Exception:
        return []

    dependencies = []

    dependencies.extend(
        data.get(
            "dependencies",
            {}
        ).keys()
    )

    dependencies.extend(
        data.get(
            "devDependencies",
            {}
        ).keys()
    )

    return dependencies


def parse_go_mod(
    content
):

    dependencies = []

    inside_block = False

    for line in content.splitlines():

        line = line.strip()

        if line.startswith(
            "require ("
        ):
            inside_block = True
            continue

        if inside_block:

            if line == ")":
                inside_block = False
                continue

            parts = line.split()

            if parts:
                dependencies.append(
                    parts[0]
                )

        elif line.startswith(
            "require "
        ):

            parts = line.split()

            if len(parts) >= 2:
                dependencies.append(
                    parts[1]
                )

    return dependencies


def parse_cargo_toml(
    content
):

    dependencies = []

    inside_dependencies = False

    for line in content.splitlines():

        stripped = line.strip()

        if stripped == "[dependencies]":
            inside_dependencies = True
            continue

        if (
            stripped.startswith("[")
            and stripped !=
            "[dependencies]"
        ):
            inside_dependencies = False

        if inside_dependencies:

            match = re.match(
                r"^([A-Za-z0-9_-]+)\s*=",
                stripped,
            )

            if match:
                dependencies.append(
                    match.group(1)
                )

    return dependencies


def parse_pom_xml(
    content
):

    dependencies = []

    try:

        root = ET.fromstring(
            content
        )

    except Exception:
        return dependencies

    for dependency in root.iter():

        if (
            dependency.tag.endswith(
                "dependency"
            )
        ):

            for child in dependency:

                if child.tag.endswith(
                    "artifactId"
                ):

                    if child.text:
                        dependencies.append(
                            child.text.strip()
                        )

    return dependencies


def parse_dependency_file(
    filename,
    content
):

    if filename in (
        "requirements.txt",
        "requirements-dev.txt",
        "Pipfile",
    ):
        return parse_python_requirements(
            content
        )

    if filename == "package.json":
        return parse_package_json(
            content
        )

    if filename == "go.mod":
        return parse_go_mod(
            content
        )

    if filename == "Cargo.toml":
        return parse_cargo_toml(
            content
        )

    if filename == "pom.xml":
        return parse_pom_xml(
            content
        )

    if filename in LOCK_FILES:
        return []

    return []


def calculate_dependency_risk(
    metrics
):

    dependency_count = int(
        metrics.get(
            "dependency_count",
            0
        )
    )

    dependency_files = int(
        metrics.get(
            "dependency_files_detected",
            0
        )
    )

    lock_files = int(
        metrics.get(
            "lock_files_detected",
            0
        )
    )

    score = 100

    if dependency_count > 50:
        score -= 30

    elif dependency_count > 25:
        score -= 18

    elif dependency_count > 15:
        score -= 10

    if dependency_files == 0:
        score -= 15

    if lock_files == 0:
        score -= 10

    return max(
        0,
        min(
            100,
            score
        )
    )


def analyze_dependencies(
    owner,
    repository,
    tree
):

    dependency_files = []
    lock_files = []
    ecosystems = {}
    dependencies = set()

    dev_dependencies = set()

    detected_files = [
        item.get(
            "path",
            ""
        )
        for item in tree
        if item.get(
            "type"
        ) == "blob"
    ]

    # Dependency parsing intentionally
    # uses GitHub raw URLs.
    import urllib.request

    for path in detected_files:

        filename = get_filename(
            path
        )

        if filename not in (
            DEPENDENCY_FILES
        ):
            continue

        ecosystem = (
            DEPENDENCY_FILES[
                filename
            ]
        )

        dependency_files.append(
            path
        )

        ecosystems[
            ecosystem
        ] = (
            ecosystems.get(
                ecosystem,
                0
            ) + 1
        )

        if filename in LOCK_FILES:
            lock_files.append(
                path
            )

        raw_url = (
            f"https://raw.githubusercontent.com/"
            f"{owner}/{repository}/HEAD/{path}"
        )

        try:

            with urllib.request.urlopen(
                raw_url,
                timeout=20,
            ) as response:

                content = (
                    response.read()
                    .decode(
                        "utf-8",
                        errors="ignore",
                    )
                )

        except Exception:
            continue

        parsed = parse_dependency_file(
            filename,
            content
        )

        for dependency in parsed:

            dependencies.add(
                dependency
            )

            if (
                filename
                == "requirements-dev.txt"
            ):
                dev_dependencies.add(
                    dependency
                )

    dependency_count = len(
        dependencies
    )

    direct_dependency_count = (
        dependency_count
    )

    dev_dependency_count = len(
        dev_dependencies
    )

    metrics = {
        "dependency_count":
            dependency_count,

        "direct_dependency_count":
            direct_dependency_count,

        "dev_dependency_count":
            dev_dependency_count,

        "dependency_files_detected":
            len(
                dependency_files
            ),

        "dependency_files":
            dependency_files,

        "dependency_ecosystems":
            ecosystems,

        "lock_files_detected":
            len(
                lock_files
            ),

        "lock_files":
            lock_files,
    }

    metrics[
        "dependency_risk_score"
    ] = Decimal(
        str(
            calculate_dependency_risk(
                metrics
            )
        )
    )

    return {
        "metrics":
            metrics,

        "dependencies":
            sorted(
                dependencies
            ),
    }
