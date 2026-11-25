import ast
import re
from decimal import Decimal


TEST_FILE_PATTERNS = (
    "test_",
    "_test.py",
    "tests/",
    "test/",
    "spec/",
    "specs/",
)


def is_test_file(path):
    lower = path.lower()

    return (
        lower.startswith(
            TEST_FILE_PATTERNS
        )
        or "/tests/" in lower
        or "/test/" in lower
    )


def detect_framework(content):

    frameworks = {}

    if re.search(
        r"\bimport\s+pytest\b|\bpytest\.",
        content
    ):
        frameworks["pytest"] = True

    if re.search(
        r"\bimport\s+unittest\b|\bunittest\.",
        content
    ):
        frameworks["unittest"] = True

    if re.search(
        r"\bfrom\s+selenium\b",
        content
    ):
        frameworks["selenium"] = True

    if re.search(
        r"\bfrom\s+playwright\b",
        content
    ):
        frameworks["playwright"] = True

    return frameworks


def analyze_python_tests(
    path,
    content
):

    try:
        tree = ast.parse(
            content
        )
    except Exception:
        return {
            "test_functions": 0,
            "test_classes": 0,
            "assertions": 0,
        }

    test_functions = 0
    test_classes = 0
    assertions = 0

    for node in ast.walk(tree):

        if isinstance(
            node,
            (
                ast.FunctionDef,
                ast.AsyncFunctionDef,
            ),
        ):

            if node.name.startswith(
                "test_"
            ):
                test_functions += 1

        elif isinstance(
            node,
            ast.ClassDef
        ):

            if node.name.startswith(
                "Test"
            ):
                test_classes += 1

        elif isinstance(
            node,
            ast.Assert
        ):
            assertions += 1

        elif isinstance(
            node,
            ast.Call
        ):

            if isinstance(
                node.func,
                ast.Attribute
            ):

                if node.func.attr in (
                    "assertEqual",
                    "assertTrue",
                    "assertFalse",
                    "assertRaises",
                    "assertIsNone",
                    "assertIsNotNone",
                    "assertIn",
                    "assertNotIn",
                ):
                    assertions += 1

    return {
        "test_functions":
            test_functions,
        "test_classes":
            test_classes,
        "assertions":
            assertions,
    }


def analyze_tests(source_files):

    test_files = []
    test_lines = 0
    test_functions = 0
    test_classes = 0
    assertions = 0

    frameworks = {}

    for item in source_files:

        path = item.get(
            "path",
            ""
        )

        content = item.get(
            "content",
            ""
        )

        if not is_test_file(
            path
        ):
            continue

        test_files.append(
            path
        )

        test_lines += (
            len(
                content.splitlines()
            )
        )

        detected = detect_framework(
            content
        )

        for framework in detected:
            frameworks[
                framework
            ] = True

        if path.endswith(
            ".py"
        ):

            result = (
                analyze_python_tests(
                    path,
                    content
                )
            )

            test_functions += (
                result[
                    "test_functions"
                ]
            )

            test_classes += (
                result[
                    "test_classes"
                ]
            )

            assertions += (
                result[
                    "assertions"
                ]
            )

    source_files_count = sum(
        1
        for item in source_files
        if not is_test_file(
            item.get(
                "path",
                ""
            )
        )
    )

    source_lines = sum(
        len(
            item.get(
                "content",
                ""
            ).splitlines()
        )
        for item in source_files
        if not is_test_file(
            item.get(
                "path",
                ""
            )
        )
    )

    if source_lines:
        test_to_source_ratio = (
            test_lines
            / source_lines
            * 100
        )
    else:
        test_to_source_ratio = 0

    if test_functions:
        assertions_per_test = (
            assertions
            / test_functions
        )
    else:
        assertions_per_test = 0

    if frameworks:
        framework_name = (
            next(iter(frameworks))
        )
    else:
        framework_name = "Unknown"

    return {
        "metrics": {
            "test_files_detected":
                len(test_files),

            "test_files_analyzed":
                len(test_files),

            "test_function_count":
                test_functions,

            "test_class_count":
                test_classes,

            "assertion_count":
                assertions,

            "test_lines":
                test_lines,

            "source_lines_for_test_ratio":
                source_lines,

            "test_to_source_ratio":
                Decimal(
                    str(
                        round(
                            test_to_source_ratio,
                            2
                        )
                    )
                ),

            "assertions_per_test":
                Decimal(
                    str(
                        round(
                            assertions_per_test,
                            2
                        )
                    )
                ),

            "test_framework":
                framework_name,

            "test_frameworks_detected":
                frameworks,
        }
    }
