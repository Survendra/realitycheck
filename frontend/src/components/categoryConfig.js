/**
 * categoryConfig.js
 *
 * Single source of truth for every health category:
 *   - display metadata
 *   - which metric keys to pull from analysis.metrics
 *   - how to format and describe each metric
 *   - which keys hold the hotspot / finding arrays
 *
 * All keys match exactly what the Python analyzers write into DynamoDB.
 */

// ─── helpers ────────────────────────────────────────────────────────────────

function pct(v) {
  if (v == null) return null;
  return `${Number(v).toFixed(1)}%`;
}

function num(v) {
  if (v == null) return null;
  return String(Number(v));
}

function dec(v, places = 1) {
  if (v == null) return null;
  return Number(v).toFixed(places);
}

function bool(v) {
  if (v == null) return null;
  return v ? "Yes" : "No";
}

// ─── category definitions ───────────────────────────────────────────────────

/**
 * Each category has:
 *   key          – matches health.scores key
 *   label        – display name
 *   icon         – emoji
 *   scoreKey     – metric key for the sub-score (may differ from health.scores)
 *   description  – one-sentence explanation of what this category measures
 *   metrics      – ordered list of { label, key, format, description }
 *   hotspotsKey  – optional key in metrics that holds an array of hotspot objects
 *   hotspotLabel – function(item) → string to display for each hotspot row
 */
export const CATEGORIES = [
  {
    key: "architecture",
    label: "Architecture",
    icon: "⬡",
    scoreKey: "architecture_score",
    description:
      "Measures how well the codebase is structured: separation of concerns, internal coupling, circular dependencies, and directory organisation.",
    metrics: [
      {
        label: "Internal coupling ratio",
        key: "internal_coupling_ratio",
        format: pct,
        description:
          "Percentage of modules that import at least one other internal module. Higher values indicate tighter coupling.",
      },
      {
        label: "Internal dependency count",
        key: "internal_dependency_count",
        format: num,
        description: "Total number of internal import edges across all modules.",
      },
      {
        label: "Circular dependencies",
        key: "circular_dependency_count",
        format: num,
        description:
          "Number of import cycles detected. Any cycle above zero is a risk.",
      },
      {
        label: "Highly coupled modules",
        key: "highly_coupled_module_count",
        format: num,
        description: "Modules with 5 or more internal dependencies.",
      },
      {
        label: "Source concentration",
        key: "source_concentration",
        format: pct,
        description:
          "Fraction of source files concentrated in the single largest directory. Values above 80 % suggest a monolithic layout.",
      },
      {
        label: "Top-level directories",
        key: "top_level_directory_count",
        format: num,
        description: "Number of distinct root-level directories.",
      },
      {
        label: "Tests separated",
        key: "tests_separated",
        format: bool,
        description: "Whether test files live in a dedicated test directory.",
      },
      {
        label: "Architecture directories detected",
        key: "detected_architecture_directories",
        format: (v) => (Array.isArray(v) && v.length ? v.join(", ") : null),
        description:
          "Recognised architectural directory names (src, services, models, etc.).",
      },
    ],
    hotspotsKey: "highly_coupled_modules",
    hotspotLabel: (item) =>
      `${item.module} — ${item.dependency_count} internal deps`,
    hotspotSeverity: () => "MEDIUM",
  },

  {
    key: "test_coverage",
    label: "Test Coverage",
    icon: "⚗",
    scoreKey: null, // derived from health.scores.test_coverage
    description:
      "Evaluates the quantity and quality of automated tests: test files, functions, assertions, and the ratio of test code to source code.",
    metrics: [
      {
        label: "Test files",
        key: "test_files_detected",
        format: num,
        description: "Number of files identified as test files.",
      },
      {
        label: "Test functions",
        key: "test_function_count",
        format: num,
        description: "Total test functions / test cases found.",
      },
      {
        label: "Assertions",
        key: "assertion_count",
        format: num,
        description: "Total assertion statements across all test files.",
      },
      {
        label: "Assertions per test",
        key: "assertions_per_test",
        format: (v) => dec(v, 1),
        description: "Average number of assertions per test function.",
      },
      {
        label: "Test-to-source ratio",
        key: "test_to_source_ratio",
        format: pct,
        description:
          "Lines of test code as a percentage of source lines. Values below 20 % suggest insufficient coverage.",
      },
      {
        label: "Test framework",
        key: "test_framework",
        format: (v) => v || null,
        description: "Primary test framework detected.",
      },
      {
        label: "Test classes",
        key: "test_class_count",
        format: num,
        description: "Number of test class definitions found.",
      },
    ],
    hotspotsKey: null,
  },

  {
    key: "documentation",
    label: "Documentation",
    icon: "☰",
    scoreKey: "documentation_score",
    description:
      "Checks for the presence and quality of README, CHANGELOG, CONTRIBUTING, and other documentation files relative to the codebase size.",
    metrics: [
      {
        label: "README present",
        key: "readme_present",
        format: bool,
        description: "Whether a README file exists at any level.",
      },
      {
        label: "README quality score",
        key: "readme_quality_score",
        format: (v) => (v != null ? `${Number(v).toFixed(0)}/100` : null),
        description:
          "Quality score based on sections present (Installation, Usage, Examples, etc.).",
      },
      {
        label: "Documentation files",
        key: "documentation_file_count",
        format: num,
        description: "Total number of documentation files (.md, .rst, .txt).",
      },
      {
        label: "Markdown files",
        key: "markdown_file_count",
        format: num,
        description: "Number of Markdown files found.",
      },
      {
        label: "Docs-to-source ratio",
        key: "documentation_to_source_ratio",
        format: pct,
        description: "Documentation files as a percentage of source files.",
      },
      {
        label: "CHANGELOG present",
        key: "changelog_present",
        format: bool,
        description: "Whether a CHANGELOG.md exists.",
      },
      {
        label: "CONTRIBUTING guide",
        key: "contributing_present",
        format: bool,
        description: "Whether a CONTRIBUTING.md exists.",
      },
      {
        label: "SECURITY policy",
        key: "security_documentation_present",
        format: bool,
        description: "Whether a SECURITY.md exists.",
      },
    ],
    hotspotsKey: null,
  },

  {
    key: "security",
    label: "Security",
    icon: "⛨",
    scoreKey: "security_score",
    description:
      "Scans source files for hardcoded secrets, dangerous API usage, insecure patterns, and calculates a penalty-based security score.",
    metrics: [
      {
        label: "Files scanned",
        key: "security_files_scanned",
        format: num,
        description: "Total source files inspected for security issues.",
      },
      {
        label: "Files with findings",
        key: "security_files_with_findings",
        format: num,
        description: "Number of files that contain at least one security finding.",
      },
      {
        label: "Total findings",
        key: "security_finding_count",
        format: num,
        description: "Total number of security findings across all files.",
      },
      {
        label: "Critical findings",
        key: "critical_security_findings",
        format: num,
        description:
          "Hardcoded AWS keys, private keys, or other critical secrets. Each deducts 30 points.",
      },
      {
        label: "High findings",
        key: "high_security_findings",
        format: num,
        description:
          "Hardcoded passwords, API keys, eval/exec calls. Each deducts 15 points.",
      },
      {
        label: "Medium findings",
        key: "medium_security_findings",
        format: num,
        description:
          "innerHTML assignments, insecure HTTP URLs. Each deducts 7 points.",
      },
    ],
    hotspotsKey: null,
  },

  {
    key: "code_complexity",
    label: "Code Complexity",
    icon: "</>",
    scoreKey: "complexity_score",
    description:
      "Measures cyclomatic complexity and nesting depth of functions. High complexity makes code harder to test, review, and maintain.",
    metrics: [
      {
        label: "Files analyzed",
        key: "complexity_files_analyzed",
        format: num,
        description: "Number of source files parsed for complexity.",
      },
      {
        label: "Functions analyzed",
        key: "complexity_functions_analyzed",
        format: num,
        description: "Total functions and methods measured.",
      },
      {
        label: "Average complexity",
        key: "average_function_complexity",
        format: (v) => dec(v, 1),
        description:
          "Mean cyclomatic complexity per function. Values above 10 are a warning sign.",
      },
      {
        label: "Maximum complexity",
        key: "max_function_complexity",
        format: num,
        description:
          "Highest single-function complexity score. Values above 20 are high-risk.",
      },
      {
        label: "High complexity functions (≥10)",
        key: "high_complexity_function_count",
        format: num,
        description: "Functions with cyclomatic complexity ≥ 10.",
      },
      {
        label: "Very high complexity (≥20)",
        key: "very_high_complexity_function_count",
        format: num,
        description:
          "Functions with cyclomatic complexity ≥ 20. Each contributes heavily to score penalty.",
      },
      {
        label: "Maximum nesting depth",
        key: "max_nesting_depth",
        format: num,
        description:
          "Deepest nesting level found. Values ≥ 6 add a score penalty.",
      },
    ],
    hotspotsKey: "complexity_hotspots",
    hotspotLabel: (item) =>
      `${item.function} in ${item.path}:${item.line ?? "?"}  — complexity ${item.complexity}, depth ${item.nesting_depth}`,
    hotspotSeverity: (item) => {
      if (item.complexity >= 30) return "CRITICAL";
      if (item.complexity >= 20) return "HIGH";
      return "MEDIUM";
    },
  },

  {
    key: "dependency",
    label: "Dependency Risk",
    icon: "⬡",
    scoreKey: "dependency_risk_score",
    description:
      "Assesses the dependency footprint: number of declared dependencies, presence of lock files, and detected ecosystems.",
    metrics: [
      {
        label: "Total dependencies",
        key: "dependency_count",
        format: num,
        description:
          "Unique packages declared across all dependency files. More than 50 carries a score penalty.",
      },
      {
        label: "Direct dependencies",
        key: "direct_dependency_count",
        format: num,
        description: "Dependencies listed in production dependency files.",
      },
      {
        label: "Dev dependencies",
        key: "dev_dependency_count",
        format: num,
        description: "Dependencies listed only in development requirement files.",
      },
      {
        label: "Dependency files",
        key: "dependency_files_detected",
        format: num,
        description:
          "Number of dependency manifest files found (requirements.txt, package.json, etc.).",
      },
      {
        label: "Lock files",
        key: "lock_files_detected",
        format: num,
        description:
          "Number of lock files found. Zero lock files add a score penalty.",
      },
      {
        label: "Ecosystems",
        key: "dependency_ecosystems",
        format: (v) =>
          v && typeof v === "object" && Object.keys(v).length
            ? Object.keys(v).join(", ")
            : null,
        description: "Package ecosystems detected (Python, Node.js, Go, etc.).",
      },
    ],
    hotspotsKey: null,
  },

  {
    key: "git_activity",
    label: "Git Activity",
    icon: "↑",
    scoreKey: null,
    description:
      "Analyses commit history to understand development cadence, contributor distribution, and how recently the project was active.",
    metrics: [
      {
        label: "Total commits",
        key: "total_commit_count",
        format: num,
        description: "Total commits fetched (up to 2 000).",
      },
      {
        label: "Contributors",
        key: "contributor_count",
        format: num,
        description: "Unique GitHub logins found in commit history.",
      },
      {
        label: "Contributor concentration",
        key: "contributor_concentration",
        format: pct,
        description:
          "Percentage of commits by the single most active contributor. Values above 80 % indicate a bus-factor risk.",
      },
      {
        label: "Days since last commit",
        key: "days_since_last_commit",
        format: num,
        description:
          "Staleness indicator. Over 90 days is LOW activity; over 180 days is STALE.",
      },
      {
        label: "Commits in last 30 days",
        key: "recent_commit_count_30d",
        format: num,
        description: "Recent development pulse.",
      },
      {
        label: "Commits in last 90 days",
        key: "recent_commit_count_90d",
        format: num,
        description: "Medium-term activity window.",
      },
      {
        label: "Commits/month (lifetime)",
        key: "commit_frequency_per_month",
        format: (v) => dec(v, 1),
        description: "Average monthly commit rate over the repository lifetime.",
      },
      {
        label: "Activity status",
        key: "recent_commit_activity",
        format: (v) => v || null,
        description: "ACTIVE / MODERATE / LOW / STALE based on days since last commit.",
      },
    ],
    hotspotsKey: null,
  },
];

/** Lookup by category key */
export const CATEGORY_MAP = Object.fromEntries(
  CATEGORIES.map((c) => [c.key, c])
);
