/**
 * AiSummary.jsx
 *
 * Generates a natural-language analysis summary entirely from the
 * real backend data already present in health + metrics.
 *
 * No external API calls. No invented numbers.
 * Every sentence is derived from a concrete measured value.
 */

import { useMemo } from "react";

// ─── helpers ──────────────────────────────────────────────────────────────────

function grade(score) {
  if (score == null) return null;
  if (score >= 80) return "strong";
  if (score >= 65) return "good";
  if (score >= 50) return "moderate";
  if (score >= 35) return "weak";
  return "poor";
}

function riskWord(riskLevel) {
  switch ((riskLevel || "").toUpperCase()) {
    case "LOW":      return "low";
    case "MEDIUM":   return "medium";
    case "HIGH":     return "high";
    case "CRITICAL": return "critical";
    default:         return "unknown";
  }
}

const CATEGORY_DISPLAY = {
  architecture:    "Architecture",
  test_coverage:   "Test Coverage",
  documentation:   "Documentation",
  security:        "Security",
  code_complexity: "Code Complexity",
  dependency:      "Dependency Risk",
  git_activity:    "Git Activity",
};

function displayName(key) {
  return CATEGORY_DISPLAY[key] ?? key;
}

// ─── sentence builders ────────────────────────────────────────────────────────

/**
 * Builds the four summary sections from real health + metrics data.
 * Returns { overallHealth, mainRisks, strongAreas, priorityImprovements }
 * Each is an array of sentence strings.
 */
function buildSummary(health, metrics) {
  const scores  = health?.scores        ?? {};
  const overall = Number(health?.overall_score ?? 0);
  const risk    = health?.risk_level    ?? null;
  const hotspots = health?.hotspots     ?? [];
  const recs    = health?.recommendations ?? [];
  const m       = metrics               ?? {};

  // ── overall health ─────────────────────────────────────────────────────────
  const overallHealth = [];

  if (overall > 0) {
    overallHealth.push(
      `The repository scores ${overall}/100 overall, reflecting ${grade(overall)} software health with ${riskWord(risk)} maintenance risk.`
    );
  }

  // Highlight the weighted score distribution
  const scoreEntries = Object.entries(scores).filter(([, v]) => v != null);
  if (scoreEntries.length > 0) {
    const avg = Math.round(scoreEntries.reduce((s, [, v]) => s + Number(v), 0) / scoreEntries.length);
    overallHealth.push(
      `Across ${scoreEntries.length} measured categories, the average category score is ${avg}/100.`
    );
  }

  // Activity context
  const activity = m.recent_commit_activity;
  if (activity) {
    const daysSince = m.days_since_last_commit != null ? Number(m.days_since_last_commit) : null;
    const actLabel = { ACTIVE: "actively maintained", MODERATE: "moderately active", LOW: "showing low activity", STALE: "stale with no recent commits" }[activity] ?? activity.toLowerCase();
    const daysPart = daysSince != null ? ` (last commit ${daysSince} day${daysSince === 1 ? "" : "s"} ago)` : "";
    overallHealth.push(`Git activity is ${actLabel}${daysPart}.`);
  }

  // ── main risks ─────────────────────────────────────────────────────────────
  const mainRisks = [];

  // Scores below 50 are real weaknesses
  const weakCategories = scoreEntries
    .filter(([, v]) => Number(v) < 50)
    .sort(([, a], [, b]) => Number(a) - Number(b));

  weakCategories.forEach(([key, val]) => {
    const evidence = evidenceForWeakCategory(key, m);
    const base = `${displayName(key)} scores ${Math.round(Number(val))}/100`;
    mainRisks.push(evidence ? `${base} — ${evidence}` : `${base}, indicating a significant gap.`);
  });

  // High-severity hotspots not already covered above
  const highHotspots = hotspots.filter(h => (h.severity || "").toUpperCase() === "HIGH");
  highHotspots.forEach(h => {
    // avoid duplicating what a weak-category sentence already says
    const alreadyCovered = weakCategories.some(([key]) =>
      displayName(key).toLowerCase() === (h.category || "").toLowerCase()
    );
    if (!alreadyCovered) {
      mainRisks.push(`${h.category}: ${h.reason}.`);
    }
  });

  if (mainRisks.length === 0) {
    mainRisks.push("No major risk areas were identified. All categories scored at an acceptable level.");
  }

  // ── strong areas ───────────────────────────────────────────────────────────
  const strongAreas = [];

  const strongCategories = scoreEntries
    .filter(([, v]) => Number(v) >= 70)
    .sort(([, a], [, b]) => Number(b) - Number(a));

  strongCategories.forEach(([key, val]) => {
    const evidence = evidenceForStrongCategory(key, m);
    const base = `${displayName(key)} scores ${Math.round(Number(val))}/100`;
    strongAreas.push(evidence ? `${base} — ${evidence}` : `${base}, which is above the healthy threshold.`);
  });

  if (strongAreas.length === 0 && scoreEntries.length > 0) {
    const best = scoreEntries.sort(([, a], [, b]) => Number(b) - Number(a))[0];
    strongAreas.push(
      `The highest-scoring category is ${displayName(best[0])} at ${Math.round(Number(best[1]))}/100.`
    );
  }

  if (strongAreas.length === 0) {
    strongAreas.push("Insufficient score data to identify strong areas.");
  }

  // ── priority improvements ─────────────────────────────────────────────────
  const priorityImprovements = [];

  // Pull top 3 recommendations from the engine
  recs.slice(0, 3).forEach(rec => {
    priorityImprovements.push(rec);
  });

  // If fewer than 3 recs, add score-based suggestions
  if (priorityImprovements.length < 3 && weakCategories.length > 0) {
    weakCategories
      .filter(([key]) => !recs.some(r => r.toLowerCase().includes(displayName(key).toLowerCase().split(" ")[0])))
      .slice(0, 3 - priorityImprovements.length)
      .forEach(([key, val]) => {
        priorityImprovements.push(
          `Improve ${displayName(key)} (currently ${Math.round(Number(val))}/100) to reduce overall maintenance risk.`
        );
      });
  }

  if (priorityImprovements.length === 0) {
    priorityImprovements.push("Continue current practices to maintain repository health.");
  }

  return { overallHealth, mainRisks, strongAreas, priorityImprovements };
}

/** Build a short evidence clause for a weak category using real metrics. */
function evidenceForWeakCategory(key, m) {
  switch (key) {
    case "test_coverage":
      if (m.test_function_count != null && Number(m.test_function_count) === 0)
        return "no test functions detected";
      if (m.test_to_source_ratio != null)
        return `test-to-source ratio is ${Number(m.test_to_source_ratio).toFixed(1)}%`;
      return null;

    case "documentation":
      if (m.readme_present === false) return "no README file found";
      if (m.readme_quality_score != null)
        return `README quality score is ${Number(m.readme_quality_score).toFixed(0)}/100`;
      return null;

    case "security":
      if (m.security_finding_count != null && Number(m.security_finding_count) > 0) {
        const crit = Number(m.critical_security_findings ?? 0);
        const high = Number(m.high_security_findings ?? 0);
        if (crit > 0) return `${crit} critical finding${crit > 1 ? "s" : ""} detected`;
        if (high > 0) return `${high} high-severity finding${high > 1 ? "s" : ""} detected`;
        return `${m.security_finding_count} findings detected`;
      }
      return null;

    case "code_complexity":
      if (m.very_high_complexity_function_count != null && Number(m.very_high_complexity_function_count) > 0)
        return `${m.very_high_complexity_function_count} very-high-complexity function${Number(m.very_high_complexity_function_count) > 1 ? "s" : ""}`;
      if (m.max_function_complexity != null)
        return `maximum function complexity is ${m.max_function_complexity}`;
      return null;

    case "architecture":
      if (m.circular_dependency_count != null && Number(m.circular_dependency_count) > 0)
        return `${m.circular_dependency_count} circular dependenc${Number(m.circular_dependency_count) > 1 ? "ies" : "y"} detected`;
      if (m.highly_coupled_module_count != null && Number(m.highly_coupled_module_count) > 0)
        return `${m.highly_coupled_module_count} highly coupled module${Number(m.highly_coupled_module_count) > 1 ? "s" : ""}`;
      return null;

    case "dependency":
      if (m.lock_files_detected != null && Number(m.lock_files_detected) === 0)
        return "no lock files found";
      if (m.dependency_count != null && Number(m.dependency_count) > 50)
        return `${m.dependency_count} declared dependencies`;
      return null;

    case "git_activity":
      if (m.days_since_last_commit != null && Number(m.days_since_last_commit) > 180)
        return `no commits in ${m.days_since_last_commit} days`;
      if (m.recent_commit_activity === "STALE") return "repository is stale";
      return null;

    default:
      return null;
  }
}

/** Build a short evidence clause for a strong category. */
function evidenceForStrongCategory(key, m) {
  switch (key) {
    case "test_coverage":
      if (m.test_function_count != null && Number(m.test_function_count) > 0)
        return `${m.test_function_count} test functions, ${m.assertion_count ?? 0} assertions`;
      return null;

    case "documentation":
      if (m.readme_present) {
        const extras = [
          m.changelog_present    && "CHANGELOG",
          m.contributing_present && "CONTRIBUTING guide",
        ].filter(Boolean);
        return extras.length ? `README present plus ${extras.join(" and ")}` : "README present";
      }
      return null;

    case "security":
      if (Number(m.security_finding_count ?? 0) === 0)
        return `${m.security_files_scanned ?? "all"} files scanned with no findings`;
      return null;

    case "code_complexity":
      if (m.average_function_complexity != null)
        return `average complexity ${Number(m.average_function_complexity).toFixed(1)} across ${m.complexity_functions_analyzed ?? "analyzed"} functions`;
      return null;

    case "architecture":
      if (Number(m.circular_dependency_count ?? 0) === 0 && m.top_level_directory_count != null)
        return `no circular dependencies, ${m.top_level_directory_count} top-level directories`;
      return null;

    case "git_activity":
      if (m.recent_commit_activity === "ACTIVE")
        return `${m.recent_commit_count_30d ?? "recent"} commits in the last 30 days`;
      if (m.contributor_count != null)
        return `${m.contributor_count} contributors`;
      return null;

    case "dependency":
      if (m.lock_files_detected != null && Number(m.lock_files_detected) > 0)
        return `lock files present, ${m.dependency_count ?? 0} declared dependencies`;
      return null;

    default:
      return null;
  }
}

// ─── SummarySection ───────────────────────────────────────────────────────────

function SummarySection({ icon, title, accent, items }) {
  if (!items?.length) return null;
  return (
    <div className="ais-section">
      <div className="ais-section-title">
        <span className="ais-section-icon" style={{ color: accent }}>{icon}</span>
        {title}
      </div>
      <ul className="ais-section-list">
        {items.map((text, i) => (
          <li key={i} className="ais-section-item">
            <span className="ais-bullet" style={{ background: accent }} />
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── AiSummary ────────────────────────────────────────────────────────────────

export default function AiSummary({ health, metrics }) {
  const summary = useMemo(
    () => buildSummary(health, metrics),
    [health, metrics]
  );

  const score = Number(health?.overall_score ?? 0);
  const statusLabel =
    score >= 80 ? "Excellent" : score >= 60 ? "Good" : score >= 40 ? "Needs Attention" : "Critical";
  const statusColor =
    score >= 80 ? "#16a34a" : score >= 60 ? "#4f46e5" : score >= 40 ? "#d97706" : "#dc2626";

  return (
    <div className="ais-root">
      {/* header */}
      <div className="ais-header">
        <div className="ais-header-left">
          <div className="ais-header-icon">✦</div>
          <div>
            <h2 className="ais-heading">AI Analysis Summary</h2>
            <p className="ais-subheading">
              Generated from measured analysis results — no external model
            </p>
          </div>
        </div>
        <div className="ais-powered-badge">
          <span className="ais-badge-dot" />
          Computed from real metrics
        </div>
      </div>

      {/* visual overall health banner */}
      <div className="ais-score-banner">
        <div className="ais-score-left">
          <span className="ais-score-value">{score}</span>
          <span className="ais-score-denom">/100</span>
          <span className="ais-score-pill" style={{ background: `${statusColor}18`, color: statusColor }}>
            {statusLabel}
          </span>
        </div>
        <div className="ais-score-bar-wrap">
          <div className="ais-score-bar-track">
            <div className="ais-score-bar-fill" style={{ width: `${Math.min(100, Math.max(0, score))}%`, background: statusColor }} />
          </div>
        </div>
      </div>

      {/* four sections in a 2×2 grid */}
      <div className="ais-grid">
        <SummarySection
          icon="◎"
          title="Overall Health"
          accent="#4f46e5"
          items={summary.overallHealth}
        />
        <SummarySection
          icon="⚠"
          title="Main Risks"
          accent="#ea580c"
          items={summary.mainRisks}
        />
        <SummarySection
          icon="✓"
          title="Strong Areas"
          accent="#16a34a"
          items={summary.strongAreas}
        />
        <SummarySection
          icon="↑"
          title="Priority Improvements"
          accent="#7c3aed"
          items={summary.priorityImprovements}
        />
      </div>
    </div>
  );
}
