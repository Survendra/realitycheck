import ast

from collections import defaultdict

from decimal import Decimal


def clamp_score(score):

    return max(
        0,
        min(
            100,
            round(
                score,
                2
            )
        )
    )


def get_module_name(
    path
):

    module = path.replace(
        "/",
        "."
    )

    if module.endswith(
        ".py"
    ):
        module = module[:-3]

    if module.endswith(
        ".__init__"
    ):
        module = module[:-9]

    return module


def extract_imports(
    content
):

    imports = set()

    try:

        tree = ast.parse(
            content
        )

    except (
        SyntaxError,
        ValueError,
        TypeError,
    ):

        return imports

    for node in ast.walk(
        tree
    ):

        if isinstance(
            node,
            ast.Import
        ):

            for alias in node.names:

                imports.add(
                    alias.name
                )

        elif isinstance(
            node,
            ast.ImportFrom
        ):

            if node.module:

                imports.add(
                    node.module
                )

    return imports


def calculate_coupling(
    source_files
):

    modules = {}

    for item in source_files:

        path = item.get(
            "path",
            ""
        )

        content = item.get(
            "content",
            ""
        )

        if not path.endswith(
            ".py"
        ):
            continue

        module_name = (
            get_module_name(
                path
            )
        )

        modules[
            module_name
        ] = {
            "path":
                path,

            "content":
                content,
        }

    internal_dependencies = (
        defaultdict(set)
    )

    for (
        module_name,
        module_data
    ) in modules.items():

        imports = extract_imports(
            module_data[
                "content"
            ]
        )

        for imported_module in imports:

            for candidate in modules:

                if candidate == (
                    module_name
                ):
                    continue

                if (
                    imported_module
                    == candidate
                    or imported_module.startswith(
                        candidate + "."
                    )
                    or candidate.startswith(
                        imported_module + "."
                    )
                ):

                    internal_dependencies[
                        module_name
                    ].add(
                        candidate
                    )

    dependency_count = sum(
        len(
            dependencies
        )
        for dependencies
        in internal_dependencies.values()
    )

    modules_with_dependencies = sum(
        1
        for dependencies
        in internal_dependencies.values()
        if dependencies
    )

    total_modules = len(
        modules
    )

    if total_modules:

        coupling_ratio = (
            modules_with_dependencies
            / total_modules
            * 100
        )

    else:

        coupling_ratio = 0

    highly_coupled_modules = []

    for (
        module_name,
        dependencies
    ) in internal_dependencies.items():

        if len(
            dependencies
        ) >= 5:

            highly_coupled_modules.append({
                "module":
                    module_name,

                "dependency_count":
                    len(
                        dependencies
                    ),
            })

    highly_coupled_modules.sort(
        key=lambda item:
            item[
                "dependency_count"
            ],
        reverse=True,
    )

    return {
        "internal_dependency_count":
            dependency_count,

        "modules_with_internal_dependencies":
            modules_with_dependencies,

        "internal_coupling_ratio":
            Decimal(
                str(
                    round(
                        coupling_ratio,
                        2
                    )
                )
            ),

        "highly_coupled_modules":
            highly_coupled_modules[:10],

        "dependency_graph":
            internal_dependencies,
    }


def detect_cycles(
    dependencies
):

    cycles = []

    def dfs(
        current,
        path,
    ):

        if current in path:

            start = path.index(
                current
            )

            cycle = (
                path[start:]
                + [current]
            )

            cycle_text = (
                " -> ".join(
                    cycle
                )
            )

            if cycle_text not in cycles:

                cycles.append(
                    cycle_text
                )

            return

        for dependency in (
            dependencies.get(
                current,
                []
            )
        ):

            dfs(
                dependency,
                path + [
                    current
                ],
            )

    for module in dependencies:

        dfs(
            module,
            []
        )

    return cycles[:10]


def analyze_architecture(
    tree,
    source_files
):

    files = [
        item.get(
            "path",
            ""
        )
        for item in tree
        if item.get(
            "type"
        ) == "blob"
    ]

    directories = [
        item.get(
            "path",
            ""
        )
        for item in tree
        if item.get(
            "type"
        ) == "tree"
    ]

    source_paths = [
        item.get(
            "path",
            ""
        )
        for item in source_files
    ]

    source_count = len(
        source_paths
    )

    file_count = len(
        files
    )

    directory_count = len(
        directories
    )

    top_level_directories = set()

    for path in files:

        parts = path.split(
            "/"
        )

        if len(parts) > 1:

            top_level_directories.add(
                parts[0]
            )

    top_level_directory_count = (
        len(
            top_level_directories
        )
    )

    directory_source_counts = {}

    for path in source_paths:

        parts = path.split(
            "/"
        )

        if len(parts) > 1:
            root = parts[0]
        else:
            root = "root"

        directory_source_counts[
            root
        ] = (
            directory_source_counts.get(
                root,
                0
            ) + 1
        )

    largest_source_directory = None
    largest_source_directory_count = 0

    if directory_source_counts:

        largest_source_directory = max(
            directory_source_counts,
            key=directory_source_counts.get,
        )

        largest_source_directory_count = (
            directory_source_counts[
                largest_source_directory
            ]
        )

    if source_count:

        source_concentration = (
            largest_source_directory_count
            / source_count
            * 100
        )

    else:

        source_concentration = 0

    test_files = [
        path
        for path in source_paths
        if (
            path.startswith(
                "test/"
            )
            or path.startswith(
                "tests/"
            )
            or "/test/" in path
            or "/tests/" in path
            or path.startswith(
                "spec/"
            )
            or path.startswith(
                "specs/"
            )
        )
    ]

    test_file_count = len(
        test_files
    )

    tests_separated = (
        test_file_count > 0
    )

    architectural_directories = {
        "src",
        "app",
        "api",
        "services",
        "service",
        "models",
        "model",
        "controllers",
        "controller",
        "routes",
        "route",
        "repositories",
        "repository",
        "utils",
        "utilities",
        "config",
        "configs",
        "core",
        "domain",
        "modules",
        "components",
        "features",
    }

    detected_architecture_directories = sorted(
        top_level_directories
        & architectural_directories
    )

    coupling_metrics = (
        calculate_coupling(
            source_files
        )
    )

    cycles = detect_cycles(
        coupling_metrics[
            "dependency_graph"
        ]
    )

    score = 100

    if source_count >= 10:

        if directory_count == 0:
            score -= 15

        if top_level_directory_count == 0:
            score -= 10

        if source_concentration >= 90:
            score -= 15

        elif source_concentration >= 75:
            score -= 8

        if not tests_separated:
            score -= 10

        if (
            coupling_metrics[
                "internal_dependency_count"
            ]
            > source_count * 2
        ):
            score -= 10

        if (
            len(
                coupling_metrics[
                    "highly_coupled_modules"
                ]
            ) >= 3
        ):
            score -= 10

        if cycles:
            score -= 15

        if len(cycles) >= 3:
            score -= 10

        if (
            top_level_directory_count >= 2
            and source_concentration < 80
        ):
            score += 5

        if detected_architecture_directories:
            score += 5

    score = clamp_score(
        score
    )

    metrics = {
        "architecture_score":
            Decimal(
                str(score)
            ),

        "architecture_file_count":
            file_count,

        "architecture_directory_count":
            directory_count,

        "top_level_directory_count":
            top_level_directory_count,

        "source_file_count":
            source_count,

        "source_concentration":
            Decimal(
                str(
                    round(
                        source_concentration,
                        2
                    )
                )
            ),

        "largest_source_directory":
            largest_source_directory
            or "",

        "largest_source_directory_count":
            largest_source_directory_count,

        "test_files_in_source_tree":
            test_file_count,

        "tests_separated":
            tests_separated,

        "detected_architecture_directories":
            detected_architecture_directories,

        "internal_dependency_count":
            coupling_metrics[
                "internal_dependency_count"
            ],

        "modules_with_internal_dependencies":
            coupling_metrics[
                "modules_with_internal_dependencies"
            ],

        "internal_coupling_ratio":
            coupling_metrics[
                "internal_coupling_ratio"
            ],

        "highly_coupled_modules":
            coupling_metrics[
                "highly_coupled_modules"
            ],

        "highly_coupled_module_count":
            len(
                coupling_metrics[
                    "highly_coupled_modules"
                ]
            ),

        "circular_dependency_count":
            len(
                cycles
            ),

        "circular_dependencies":
            cycles,
    }

    return {
        "metrics":
            metrics
    }
