import json
import os
import urllib.request
import urllib.error

from datetime import datetime, timezone
from collections import Counter


GITHUB_API = "https://api.github.com"


def github_get(endpoint):
    """
    Fetch data from the GitHub API.
    """

    url = GITHUB_API + endpoint

    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "RealityCheck",
        },
    )

    token = os.environ.get(
        "GITHUB_TOKEN"
    )

    if token:
        request.add_header(
            "Authorization",
            f"Bearer {token}",
        )

    try:
        with urllib.request.urlopen(
            request,
            timeout=30,
        ) as response:

            return json.loads(
                response.read().decode(
                    "utf-8"
                )
            )

    except urllib.error.HTTPError as error:

        body = error.read().decode(
            "utf-8",
            errors="ignore",
        )

        raise RuntimeError(
            f"GitHub API error "
            f"{error.code}: {body}"
        )


def parse_github_url(repository_url):

    url = repository_url.rstrip(
        "/"
    )

    if url.endswith(".git"):
        url = url[:-4]

    parts = url.split("/")

    if len(parts) < 2:
        raise ValueError(
            "Invalid GitHub repository URL"
        )

    owner = parts[-2]
    repository = parts[-1]

    return owner, repository


def fetch_all_commits(
    owner,
    repository,
    branch,
    max_pages=20,
):
    """
    Fetch up to 2,000 commits using
    GitHub pagination.
    """

    commits = []

    for page in range(
        1,
        max_pages + 1,
    ):

        data = github_get(
            f"/repos/{owner}/{repository}/commits"
            f"?sha={branch}"
            f"&per_page=100"
            f"&page={page}"
        )

        if not data:
            break

        if not isinstance(
            data,
            list,
        ):
            break

        commits.extend(data)

        if len(data) < 100:
            break

    return commits


def calculate_git_activity(
    commits
):
    """
    Calculate repository activity
    from the fetched commit history.
    """

    now = datetime.now(
        timezone.utc
    )

    contributor_commits = Counter()

    recent_30 = 0
    recent_90 = 0
    recent_180 = 0

    commit_dates = []

    for commit in commits:

        author = (
            commit.get("author")
            or {}
        )

        login = (
            author.get("login")
            or "unknown"
        )

        contributor_commits[
            login
        ] += 1

        commit_data = (
            commit.get("commit")
            or {}
        )

        author_data = (
            commit_data.get("author")
            or {}
        )

        date = author_data.get(
            "date"
        )

        if not date:
            continue

        try:

            commit_date = (
                datetime.fromisoformat(
                    date.replace(
                        "Z",
                        "+00:00",
                    )
                )
            )

        except ValueError:
            continue

        commit_dates.append(
            commit_date
        )

        age_days = (
            now - commit_date
        ).days

        if age_days <= 30:
            recent_30 += 1

        if age_days <= 90:
            recent_90 += 1

        if age_days <= 180:
            recent_180 += 1

    total_commits = len(
        commits
    )

    contributor_count = len(
        contributor_commits
    )

    if total_commits > 0:

        largest_contributor_count = max(
            contributor_commits.values()
        )

        contributor_concentration = (
            largest_contributor_count
            / total_commits
            * 100
        )

    else:

        contributor_concentration = 0

    if commit_dates:

        first_commit_date = min(
            commit_dates
        )

        last_commit_date = max(
            commit_dates
        )

        days_since_last_commit = (
            now - last_commit_date
        ).days

        repository_age_days = (
            now - first_commit_date
        ).days

    else:

        first_commit_date = None
        last_commit_date = None
        days_since_last_commit = 0
        repository_age_days = 0

    if repository_age_days > 0:

        commit_frequency_per_month = (
            total_commits
            / repository_age_days
            * 30
        )

    else:

        commit_frequency_per_month = 0

    if days_since_last_commit > 180:
        recent_commit_activity = "STALE"

    elif days_since_last_commit > 90:
        recent_commit_activity = "LOW"

    elif days_since_last_commit > 30:
        recent_commit_activity = "MODERATE"

    else:
        recent_commit_activity = "ACTIVE"

    return {
        "total_commit_count":
            total_commits,

        "recent_commit_count_30d":
            recent_30,

        "recent_commit_count_90d":
            recent_90,

        "recent_commit_count_180d":
            recent_180,

        "contributor_count":
            contributor_count,

        "contributor_concentration":
            round(
                contributor_concentration,
                2,
            ),

        "first_commit_date":
            (
                first_commit_date.isoformat()
                if first_commit_date
                else None
            ),

        "last_commit_date":
            (
                last_commit_date.isoformat()
                if last_commit_date
                else None
            ),

        "days_since_last_commit":
            days_since_last_commit,

        "repository_age_days":
            repository_age_days,

        "commit_frequency_per_month":
            round(
                commit_frequency_per_month,
                2,
            ),

        "recent_commit_activity":
            recent_commit_activity,

        "average_commits_per_contributor":
            round(
                total_commits
                / contributor_count,
                2,
            )
            if contributor_count
            else 0,
    }


def calculate_language_distribution(
    tree
):
    extensions = {
        ".py": "Python",
        ".js": "JavaScript",
        ".jsx": "JavaScript",
        ".ts": "TypeScript",
        ".tsx": "TypeScript",
        ".java": "Java",
        ".go": "Go",
        ".rs": "Rust",
        ".cpp": "C++",
        ".c": "C",
        ".cs": "C#",
        ".rb": "Ruby",
        ".php": "PHP",
        ".kt": "Kotlin",
        ".swift": "Swift",
        ".md": "Markdown",
        ".html": "HTML",
        ".css": "CSS",
    }

    distribution = Counter()

    for item in tree:

        if item.get("type") != "blob":
            continue

        path = item.get(
            "path",
            "",
        )

        lower = path.lower()

        for extension, language in (
            extensions.items()
        ):

            if lower.endswith(
                extension
            ):

                distribution[
                    language
                ] += 1

                break

    return dict(
        distribution
    )


def analyze_repository(
    repository_url
):

    owner, repository = (
        parse_github_url(
            repository_url
        )
    )

    repo_data = github_get(
        f"/repos/{owner}/{repository}"
    )

    default_branch = (
        repo_data.get(
            "default_branch"
        )
        or "main"
    )

    tree_data = github_get(
        f"/repos/{owner}/{repository}"
        f"/git/trees/{default_branch}"
        f"?recursive=1"
    )

    tree = tree_data.get(
        "tree",
        []
    )

    commits = fetch_all_commits(
        owner,
        repository,
        default_branch,
    )

    git_metrics = (
        calculate_git_activity(
            commits
        )
    )

    files = [
        item
        for item in tree
        if item.get("type")
        == "blob"
    ]

    directories = [
        item
        for item in tree
        if item.get("type")
        == "tree"
    ]

    file_sizes = [
        {
            "path": item.get(
                "path",
                ""
            ),
            "size_bytes":
                item.get(
                    "size",
                    0,
                ),
        }
        for item in files
    ]

    file_sizes.sort(
        key=lambda item:
            item["size_bytes"],
        reverse=True,
    )

    return {
        "repository": {
            "owner":
                owner,

            "name":
                repository,

            "default_branch":
                default_branch,

            "stars":
                repo_data.get(
                    "stargazers_count",
                    0,
                ),

            "forks":
                repo_data.get(
                    "forks_count",
                    0,
                ),

            "open_issues":
                repo_data.get(
                    "open_issues_count",
                    0,
                ),
        },

        "git_metrics":
            git_metrics,

        "tree":
            tree,

        "metrics": {
            "file_count":
                len(files),

            "directory_count":
                len(directories),

            "language_distribution":
                calculate_language_distribution(
                    tree
                ),

            "largest_files":
                file_sizes[:10],

            "large_file_count":
                sum(
                    1
                    for item
                    in file_sizes
                    if item[
                        "size_bytes"
                    ] > 100000
                ),
        },
    }
