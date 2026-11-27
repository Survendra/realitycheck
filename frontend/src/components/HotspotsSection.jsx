import { getSeverityMeta, categoriseRecommendation } from "./findingsUtils";

// ─── Evidence builders ────────────────────────────────────────────────────────
// Each function receives analysis.metrics and returns an array of
// { label, value } pairs that are relevant for that hotspot category.

function evidenceForCategory(category, metrics) {
  if (!metrics) return [];
  const m = metrics;

  switch (category) {
    case "Code Complexity":
      return [
        { label: "Very-high complexity fns", value: m.very_high_complexity_function_count },
        { label: "High complexity fns (≥10)",  value: m.high_complexity_function_count },
        { label: "Max complexity",             value: m.max_function_complexity },
        { label: "Avg complexity",             value: m.average_function_complexity != null ? Number(m.average_function_complexity).toFixed(1) : null },
        { label: "Max nesting depth",          value: m.max_nesting_depth },
      ].filter((e) => e.value != null && e.value !== "");

    case "Architecture":
      return [
        { label: "Circular dependencies",   value: m.circular_dependency_count },
        { label: "Highly coupled modules",  value: m.highly_coupled_module_count },
        { label: "Internal deps",           value: m.internal_dependency_count },
        { label: "Coupling ratio",          value: m.internal_coupling_ratio != null ? `${Number(m.internal_coupling_ratio).toFixed(1)}%` : null },
        { label: "Source concentration",    value: m.source_concentration != null ? `${Number(m.source_concentration).toFixed(1)}%` : null },
      ].filter((e) => e.value != null && e.value !== "");

    case "Git Activity":
      return [
        { label: "Days since last commit",    value: m.days_since_last_commit },
        { label: "Activity status",           value: m.recent_commit_activity },
        { label: "Commits (last 90d)",        value: m.recent_commit_count_90d },
        { label: "Contributor concentration", value: m.contributor_concentration != null ? `${Number(m.contributor_concentration).toFixed(1)}%` : null },
        { label: "Contributors",              value: m.contributor_count },
      ].filter((e) => e.value != null && e.value !== "");

    case "Ownership Risk":
      return [
        { label: "Contributor concentration", value: m.contributor_concentration != null ? `${Number(m.contributor_concentration).toFixed(1)}%` : null },
        { label: "Contributors",              value: m.contributor_count },
        { label: "Top contributor commits",   value: m.total_commit_count && m.contributor_concentration != null ? Math.round(Number(m.total_commit_count) * Number(m.contributor_concentration) / 100) : null },
      ].filter((e) => e.value != null && e.value !== "");

    case "Documentation":
      return [
        { label: "README present",        value: m.readme_present != null ? (m.readme_present ? "Yes" : "No") : null },
        { label: "README quality",        value: m.readme_quality_score != null ? `${Number(m.readme_quality_score).toFixed(0)}/100` : null },
        { label: "Docs-to-source ratio",  value: m.documentation_to_source_ratio != null ? `${Number(m.documentation_to_source_ratio).toFixed(1)}%` : null },
        { label: "Documentation files",   value: m.documentation_file_count },
        { label: "CHANGELOG",             value: m.changelog_present != null ? (m.changelog_present ? "Yes" : "No") : null },
      ].filter((e) => e.value != null && e.value !== "");

    case "Security":
      return [
        { label: "Total findings",      value: m.security_finding_count },
        { label: "Critical",            value: m.critical_security_findings },
        { label: "High",                value: m.high_security_findings },
        { label: "Medium",              value: m.medium_security_findings },
        { label: "Files affected",      value: m.security_files_with_findings },
      ].filter((e) => e.value != null && e.value !== "" && Number(e.value) !== 0);

    case "Dependency Risk":
      return [
        { label: "Total dependencies",   value: m.dependency_count },
        { label: "Dependency files",     value: m.dependency_files_detected },
        { label: "Lock files",           value: m.lock_files_detected },
        { label: "Ecosystems",           value: m.dependency_ecosystems && typeof m.dependency_ecosystems === "object" ? Object.keys(m.dependency_ecosystems).join(", ") : null },
      ].filter((e) => e.value != null && e.value !== "");

    default:
      return [];
  }
}

// ─── CATEGORY_ACTION — brief actionable text per hotspot category ─────────────

const CATEGORY_ACTION = {
  "Code Complexity":  "Refactor the most complex functions to reduce cyclomatic complexity and nesting depth.",
  "Architecture":     "Break import cycles and reduce coupling by extracting shared logic into dedicated modules.",
  "Git Activity":     "Review the repository maintenance schedule and triage any pending issues or pull requests.",
  "Ownership Risk":   "Encourage knowledge-sharing sessions and distribute commit ownership across the team.",
  "Documentation":    "Add or improve README sections covering Installation, Usage, and configuration.",
  "Security":         "Review and remediate all security findings, starting with Critical and High severity.",
  "Dependency Risk":  "Audit declared dependencies, remove unused ones, and ensure lock files are committed.",
};

// ─── EvidencePill ─────────────────────────────────────────────────────────────

function EvidencePill({ label, value }) {
  if (value == null || value === "") return null;
  return (
    <span className="hs-evidence-pill">
      <span className="hs-evidence-label">{label}</span>
      <span className="hs-evidence-value">{String(value)}</span>
    </span>
  );
}

// ─── HotspotCard ─────────────────────────────────────────────────────────────

function HotspotCard({ hotspot, metrics, index }) {
  const meta    = getSeverityMeta(hotspot.severity);
  const evidence = evidenceForCategory(hotspot.category, metrics);
  const action   = CATEGORY_ACTION[hotspot.category] ?? null;

  return (
    <div
      className="hs-card"
      style={{ borderLeftColor: meta.color }}
    >
      {/* top row */}
      <div className="hs-card-top">
        <span className="hs-index">{index + 1}</span>
        <div className="hs-card-badges">
          <span
            className="hs-sev-badge"
            style={{ background: meta.bg, color: meta.color }}
          >
            {meta.label}
          </span>
          <span className="hs-category-tag">{hotspot.category}</span>
        </div>
      </div>

      {/* reason / title */}
      <p className="hs-reason">{hotspot.reason ?? "Issue detected"}</p>

      {/* metric evidence */}
      {evidence.length > 0 && (
        <div className="hs-evidence-row">
          {evidence.map((e) => (
            <EvidencePill key={e.label} label={e.label} value={e.value} />
          ))}
        </div>
      )}

      {/* recommended action */}
      {action && (
        <div className="hs-action">
          <span className="hs-action-icon">→</span>
          <span className="hs-action-text">{action}</span>
        </div>
      )}
    </div>
  );
}

// ─── RecommendationRow ────────────────────────────────────────────────────────

function RecommendationRow({ text, index }) {
  const cat = categoriseRecommendation(text);
  const num = String(index + 1).padStart(2, "0");
  return (
    <li className="hs-rec-item">
      <span className="hs-rec-num">{num}</span>
      <div className="hs-rec-body">
        <span className="hs-rec-text">{text}</span>
        {cat && <span className="hs-rec-cat">{cat}</span>}
      </div>
    </li>
  );
}

// ─── HotspotsSection ─────────────────────────────────────────────────────────

export default function HotspotsSection({ health, metrics }) {
  const hotspots       = health?.hotspots       ?? [];
  const recommendations = health?.recommendations ?? [];

  // Count by severity for the summary strip
  const severityCounts = hotspots.reduce((acc, h) => {
    const k = (h.severity || "MEDIUM").toUpperCase();
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});

  if (hotspots.length === 0 && recommendations.length === 0) {
    return (
      <div className="hs-root">
        <div className="hs-header">
          <div>
            <h2 className="hs-heading">Hotspots &amp; Recommendations</h2>
            <p className="hs-subheading">Risk areas identified by the analysis engine</p>
          </div>
        </div>
        <div className="hs-empty">
          <div className="hs-empty-icon">✓</div>
          <div className="hs-empty-title">No hotspots detected</div>
          <div className="hs-empty-sub">The repository passed all health checks.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="hs-root">
      {/* header */}
      <div className="hs-header">
        <div>
          <h2 className="hs-heading">Hotspots &amp; Recommendations</h2>
          <p className="hs-subheading">Risk areas identified by the analysis engine</p>
        </div>
        <div className="hs-summary-strip">
          {Object.entries(severityCounts).map(([sev, count]) => {
            const m = getSeverityMeta(sev);
            return (
              <div key={sev} className="hs-summary-pill" style={{ background: m.bg, color: m.color }}>
                <span className="hs-summary-count">{count}</span>
                <span className="hs-summary-label">{m.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="hs-body">
        {/* hotspot cards column */}
        {hotspots.length > 0 && (
          <div className="hs-cards-col">
            <h3 className="hs-col-title">
              <span className="hs-col-icon">🔥</span>
              Hotspots
              <span className="hs-col-count">{hotspots.length}</span>
            </h3>
            <div className="hs-cards-list">
              {hotspots.map((h, i) => (
                <HotspotCard
                  key={i}
                  hotspot={h}
                  metrics={metrics}
                  index={i}
                />
              ))}
            </div>
          </div>
        )}

        {/* recommendations column */}
        {recommendations.length > 0 && (
          <div className="hs-rec-col">
            <h3 className="hs-col-title">
              <span className="hs-col-icon">💡</span>
              Recommendations
              <span className="hs-col-count">{recommendations.length}</span>
            </h3>
            <ol className="hs-rec-list">
              {recommendations.map((text, i) => (
                <RecommendationRow key={i} text={text} index={i} />
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
