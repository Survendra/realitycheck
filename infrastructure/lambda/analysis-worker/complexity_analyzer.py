import ast
from decimal import Decimal


def calculate_complexity(node):
    complexity = 1

    for child in ast.walk(node):
        if isinstance(
            child,
            (
                ast.If,
                ast.For,
                ast.AsyncFor,
                ast.While,
                ast.Try,
                ast.With,
                ast.AsyncWith,
                ast.ExceptHandler,
                ast.IfExp,
            ),
        ):
            complexity += 1

        elif isinstance(
            child,
            (
                ast.BoolOp,
            ),
        ):
            complexity += max(
                0,
                len(child.values) - 1
            )

    return complexity


def calculate_nesting_depth(node):
    max_depth = 0

    def walk(current, depth):
        nonlocal max_depth

        max_depth = max(
            max_depth,
            depth
        )

        for child in ast.iter_child_nodes(
            current
        ):
            if isinstance(
                child,
                (
                    ast.If,
                    ast.For,
                    ast.AsyncFor,
                    ast.While,
                    ast.Try,
                    ast.With,
                    ast.AsyncWith,
                ),
            ):
                walk(
                    child,
                    depth + 1
                )
            else:
                walk(
                    child,
                    depth
                )

    walk(node, 0)

    return max_depth


def analyze_python_file(path, content):
    try:
        tree = ast.parse(content)
    except (
        SyntaxError,
        ValueError,
        TypeError,
    ):
        return {
            "path": path,
            "functions": [],
            "class_count": 0,
        }

    functions = []
    class_count = 0

    for node in ast.walk(tree):

        if isinstance(
            node,
            (
                ast.FunctionDef,
                ast.AsyncFunctionDef,
            ),
        ):

            complexity = (
                calculate_complexity(node)
            )

            nesting = (
                calculate_nesting_depth(node)
            )

            functions.append({
                "path": path,
                "function": node.name,
                "line": getattr(
                    node,
                    "lineno",
                    None
                ),
                "complexity": complexity,
                "nesting_depth": nesting,
            })

        elif isinstance(
            node,
            ast.ClassDef
        ):
            class_count += 1

    return {
        "path": path,
        "functions": functions,
        "class_count": class_count,
    }


def analyze_complexity(source_files):

    all_functions = []
    files_analyzed = 0
    class_count = 0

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

        result = analyze_python_file(
            path,
            content
        )

        files_analyzed += 1
        class_count += result[
            "class_count"
        ]

        all_functions.extend(
            result["functions"]
        )

    total_complexity = sum(
        item["complexity"]
        for item in all_functions
    )

    function_count = len(
        all_functions
    )

    if function_count:
        average_complexity = (
            total_complexity
            / function_count
        )
    else:
        average_complexity = 0

    max_complexity = max(
        (
            item["complexity"]
            for item in all_functions
        ),
        default=0
    )

    max_nesting_depth = max(
        (
            item["nesting_depth"]
            for item in all_functions
        ),
        default=0
    )

    high_complexity = [
        item
        for item in all_functions
        if item["complexity"] >= 10
    ]

    very_high_complexity = [
        item
        for item in all_functions
        if item["complexity"] >= 20
    ]

    # More balanced score.
    score = 100

    if max_complexity > 30:
        score -= 25
    elif max_complexity > 20:
        score -= 18
    elif max_complexity > 10:
        score -= 10

    if len(very_high_complexity) >= 5:
        score -= 25
    elif len(very_high_complexity) >= 3:
        score -= 18
    elif len(very_high_complexity) >= 1:
        score -= 10

    if len(high_complexity) >= 10:
        score -= 20
    elif len(high_complexity) >= 5:
        score -= 12
    elif len(high_complexity) >= 1:
        score -= 5

    if max_nesting_depth >= 8:
        score -= 10
    elif max_nesting_depth >= 6:
        score -= 5

    score = max(
        0,
        min(100, score)
    )

    top_complex_functions = sorted(
        all_functions,
        key=lambda item: (
            item["complexity"],
            item["nesting_depth"],
        ),
        reverse=True,
    )[:10]

    return {
        "metrics": {
            "complexity_score": Decimal(
                str(score)
            ),
            "complexity_files_analyzed":
                files_analyzed,
            "complexity_functions_analyzed":
                function_count,
            "total_complexity":
                total_complexity,
            "average_function_complexity":
                Decimal(
                    str(
                        round(
                            average_complexity,
                            2
                        )
                    )
                ),
            "max_function_complexity":
                max_complexity,
            "max_nesting_depth":
                max_nesting_depth,
            "high_complexity_function_count":
                len(high_complexity),
            "very_high_complexity_function_count":
                len(
                    very_high_complexity
                ),
            "complexity_hotspots":
                top_complex_functions,
            "class_count":
                class_count,
        }
    }
