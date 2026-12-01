import re
from decimal import Decimal


SOURCE_EXTENSIONS = {
    ".py": "Python",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".java": "Java",
    ".c": "C",
    ".h": "C",
    ".cpp": "C++",
    ".hpp": "C++",
    ".cs": "C#",
    ".go": "Go",
    ".rs": "Rust",
    ".rb": "Ruby",
    ".php": "PHP",
}


def is_source_file(path):
    path_lower = path.lower()

    for extension in SOURCE_EXTENSIONS:
        if path_lower.endswith(extension):
            return True

    return False


def detect_language(path):
    path_lower = path.lower()

    for extension, language in SOURCE_EXTENSIONS.items():
        if path_lower.endswith(extension):
            return language

    return None


def get_file_content(owner, repository, path):
    import base64
    import json
    import os
    import urllib.parse
    import urllib.request

    encoded_path = urllib.parse.quote(
        path,
        safe="/",
    )

    url = (
        f"https://api.github.com/repos/"
        f"{owner}/{repository}/contents/"
        f"{encoded_path}"
    )

    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "RealityCheck",
        },
    )

    token = os.environ.get("GITHUB_TOKEN")
    if token:
        request.add_header("Authorization", f"Bearer {token}")

    with urllib.request.urlopen(
        request,
        timeout=20,
    ) as response:
        data = json.loads(
            response.read().decode("utf-8")
        )

    if data.get("encoding") == "base64":
        return base64.b64decode(
            data["content"]
        ).decode(
            "utf-8",
            errors="ignore",
        )

    return data.get("content", "")


def count_functions(content, language):
    if language == "Python":
        return len(
            re.findall(
                r"^\s*def\s+\w+\s*\(",
                content,
                re.MULTILINE,
            )
        )

    if language in {
        "JavaScript",
        "TypeScript",
    }:
        count = len(
            re.findall(
                r"\bfunction\s+\w+\s*\(",
                content,
            )
        )

        count += len(
            re.findall(
                r"\b(?:const|let|var)\s+\w+\s*=\s*"
                r"(?:async\s*)?\([^)]*\)\s*=>",
                content,
            )
        )

        return count

    if language in {
        "Java",
        "C",
        "C++",
        "C#",
        "Go",
        "Rust",
    }:
        return len(
            re.findall(
                r"^\s*(?:public|private|protected|static|"
                r"async|inline|func|fn|\w+\s+)"
                r"[\w<>\[\]]+\s+\w+\s*\([^;{}]*\)\s*"
                r"(?:\{|$)",
                content,
                re.MULTILINE,
            )
        )

    return 0


def count_classes(content, language):
    if language == "Python":
        pattern = r"^\s*class\s+\w+"
    elif language in {
        "JavaScript",
        "TypeScript",
        "Java",
        "C++",
        "C#",
        "Ruby",
    }:
        pattern = r"\bclass\s+\w+"
    else:
        return 0

    return len(
        re.findall(
            pattern,
            content,
            re.MULTILINE,
        )
    )


def analyze_code(
    owner,
    repository,
    tree,
    max_source_files=50,
):
    from test_analyzer import is_test_file

    source_files = sorted(
        [
            item
            for item in tree
            if item.get("type") == "blob"
            and is_source_file(
                item.get("path", "")
            )
        ],
        key=lambda item: item.get("path", ""),
    )

    source_files_detected = len(
        source_files
    )

    test_items = [
        item for item in source_files
        if is_test_file(item.get("path", ""))
    ]
    non_test_items = [
        item for item in source_files
        if not is_test_file(item.get("path", ""))
    ]
    test_quota = min(len(test_items), max(10, max_source_files // 3))
    non_test_quota = max_source_files - test_quota
    selected_non_test = non_test_items[:non_test_quota]
    remaining = max_source_files - len(selected_non_test)
    selected_test = test_items[:remaining]
    source_files = selected_non_test + selected_test

    total_lines = 0
    blank_lines = 0
    comment_lines = 0
    todo_count = 0
    fixme_count = 0
    function_count = 0
    class_count = 0
    total_source_size = 0
    large_file_count = 0

    language_distribution = {}

    analyzed_files = []

    for item in source_files:
        path = item.get(
            "path",
            "",
        )

        size = item.get(
            "size",
            0,
        )

        if size > 10000:
            large_file_count += 1

        if size > 200000:
            continue

        try:
            content = get_file_content(
                owner,
                repository,
                path,
            )
        except Exception:
            continue

        if not content:
            continue

        language = detect_language(
            path
        )

        if language:
            language_distribution[
                language
            ] = (
                language_distribution.get(
                    language,
                    0,
                )
                + 1
            )

        lines = content.splitlines()

        total_lines += len(lines)

        total_source_size += size

        blank_lines += sum(
            1
            for line in lines
            if not line.strip()
        )

        comment_lines += sum(
            1
            for line in lines
            if line.strip().startswith(
                (
                    "#",
                    "//",
                    "/*",
                    "*",
                    "*/",
                )
            )
        )

        todo_count += len(
            re.findall(
                r"\bTODO\b",
                content,
                re.IGNORECASE,
            )
        )

        fixme_count += len(
            re.findall(
                r"\bFIXME\b",
                content,
                re.IGNORECASE,
            )
        )

        function_count += (
            count_functions(
                content,
                language,
            )
        )

        class_count += (
            count_classes(
                content,
                language,
            )
        )

        analyzed_files.append(
            {
                "path": path,
                "size_bytes": len(content.encode("utf-8")),
		"content": content,
            }
        )

    if total_lines > 0:
        comment_ratio = (
            comment_lines
            / total_lines
            * 100
        )
    else:
        comment_ratio = 0

    if len(analyzed_files) > 0:
        average_file_size = (
            total_source_size
            / len(analyzed_files)
        )
    else:
        average_file_size = 0

    largest_files = sorted(
	[
       	  {
            "path": item["path"],
            "size_bytes": item["size_bytes"],
          }
          for item in analyzed_files
        ],
   	key=lambda item: item["size_bytes"],
    	reverse=True,
    )[:10]
    metrics = {
        "source_files_detected": (
            source_files_detected
        ),
        "source_files_analyzed": (
            len(analyzed_files)
        ),
        "total_lines": total_lines,
        "blank_lines": blank_lines,
        "comment_lines": comment_lines,
        "comment_ratio": Decimal(
            str(
                round(
                    comment_ratio,
                    2,
                )
            )
        ),
        "todo_count": todo_count,
        "fixme_count": fixme_count,
        "function_count": function_count,
        "class_count": class_count,
        "large_file_count": (
            large_file_count
        ),
        "average_file_size_bytes": Decimal(
            str(
                round(
                    average_file_size,
                    2,
                )
            )
        ),
        "total_source_size_bytes": (
            total_source_size
        ),
        "language_distribution": (
            language_distribution
        ),
        "largest_files": largest_files,
    }

    return {
        "source_files": analyzed_files,
        "metrics": metrics,
    }
