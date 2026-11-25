import { useState, useMemo } from "react";
import {
  sortFindings,
  collectCategories,
  buildEvidencePills,
  buildMetricFindings,
  mergeFindings,
  categoriseRecommendation,
  getSeverityMeta,
  SEVERITY_ORDER,
} from "./findingsUtils";

// ─── SeverityBadge ───────────────────────────────────────────────────────────

function SeverityBadge({ severity }) {
  const meta = getSeverityMeta(severity);
  return (
    <span
      className="fp-sev-badge"
      style={{ background: meta.bg, color: meta.color }}
      aria-label={`Severity: ${meta.label}`}
    >
      {meta.label}
    </span>
  );
}

// ─── EvidencePill ────────────────────────────────────────────────────────────

function EvidencePill({ label, value }) {
  if (value == null || value === "") return null;
  // Truncate very long file paths from the left
  const display =
    label === "File" && value.length > 40
      ? "…" + value.slice(-40)
      : value;
  return (
    <span className="fp-evidence-pill" title={value}>
      <span className="fp-evidence-label">{label}</span>
      <span className="fp-evidence-value">{display}</span>
    </span>
  );
}

// ─── FindingCard ─────────────────────────────────────────────────────────────

function FindingCard({ finding }) {
  const [expanded, setExpanded] = useState(false);
  const pills = buildEvidencePills(finding);
  const meta  = getSeverityMeta(finding.severity);
  const hasExtra = pills.length > 0 || finding.description;

  return (
    <div
      className={`fp-card fp-card--${(finding.severity || "info").toLowerCase()}`}
      style={{ borderLeftColor: meta.color }}
    >
      <div className="fp-card-header">
        <div className="fp-card-left">
          <SeverityBadge severity={finding.severity} />
          {finding.category && (
            <span className="fp-category-tag">{finding.category}</span>
          )}
        </div>

        {hasExtra && (
          <button
            className="fp-expand-btn"
            onClick={() => setExpanded((p) => !p)}
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse details" : "Expand details"}
          >
            {expanded ? "▲ Less" : "▼ More"}
          </button>
        )}
      </div>

      <div className="fp-card-title">{finding.title}</div>

      {expanded && (
        <div className="fp-card-body">
          {finding.description && finding.description !== finding.title && (
            <p className="fp-card-desc">{finding.description}</p>
          )}
          {pills.length > 0 && (
            <div className="fp-evidence-row">
              {pills.map((p) => (
                <EvidencePill key={p.label} label={p.label} value={p.value} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── FilterBar ───────────────────────────────────────────────────────────────

function FilterBar({ severityFilter, categoryFilter, categories, onSeverity, onCategory, counts }) {
  const severities = ["All", ...SEVERITY_ORDER.slice(0, 4)]; // All, Critical, High, Medium, Low

  return (
    <div className="fp-filter-bar">
      <div className="fp-filter-group">
        <span className="fp-filter-label">Severity</span>
        {severities.map((sev) => {
          const count = sev === "All"
            ? counts.total
            : (counts.bySev[sev.toUpperCase()] ?? 0);
          if (count === 0 && sev !== "All") return null;
          return (
            <button
              key={sev}
              className={`fp-filter-btn${severityFilter === sev ? " fp-filter-btn--active" : ""}`}
              onClick={() => onSeverity(sev)}
            >
              {sev}
              <span className="fp-filter-count">{count}</span>
            </button>
          );
        })}
      </div>

      {categories.length > 2 && (
        <div className="fp-filter-group">
          <span className="fp-filter-label">Category</span>
          <select
            className="fp-filter-select"
            value={categoryFilter}
            onChange={(e) => onCategory(e.target.value)}
            aria-label="Filter by category"
          >
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

// ─── RecommendationList ──────────────────────────────────────────────────────

function RecommendationList({ recommendations }) {
  if (!recommendations?.length) return null;

  return (
    <div className="fp-rec-section">
      <h3 className="fp-rec-title">
        <span className="fp-rec-icon">💡</span>
        Recommendations
        <span className="fp-rec-count">{recommendations.length}</span>
      </h3>
      <ol className="fp-rec-list">
        {recommendations.map((text, i) => {
          const cat = categoriseRecommendation(text);
          return (
            <li key={i} className="fp-rec-item">
              <span className="fp-rec-num">{i + 1}</span>
              <div className="fp-rec-body">
                <span className="fp-rec-text">{text}</span>
                {cat && <span className="fp-rec-cat">{cat}</span>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ─── FindingsPanel ───────────────────────────────────────────────────────────

export default function FindingsPanel({ health, metrics, findings: dbFindings, findingsLoading }) {
  const [severityFilter, setSeverityFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");

  // Build the full merged findings list
  const allFindings = useMemo(() => {
    const metric = buildMetricFindings(metrics);
    const merged = mergeFindings(dbFindings ?? [], metric);
    return sortFindings(merged);
  }, [dbFindings, metrics]);

  // Category list for the filter dropdown
  const categories = useMemo(
    () => collectCategories(allFindings),
    [allFindings]
  );

  // Counts for filter badges
  const counts = useMemo(() => {
    const bySev = {};
    allFindings.forEach((f) => {
      const k = (f.severity || "INFO").toUpperCase();
      bySev[k] = (bySev[k] ?? 0) + 1;
    });
    return { total: allFindings.length, bySev };
  }, [allFindings]);

  // Apply filters
  const visible = useMemo(() => {
    return allFindings.filter((f) => {
      const sevMatch =
        severityFilter === "All" ||
        (f.severity || "INFO").toUpperCase() === severityFilter.toUpperCase();
      const catMatch =
        categoryFilter === "All" || f.category === categoryFilter;
      return sevMatch && catMatch;
    });
  }, [allFindings, severityFilter, categoryFilter]);

  const recommendations = health?.recommendations ?? [];

  return (
    <div className="fp-root">
      {/* ── Header ── */}
      <div className="fp-header">
        <div>
          <h2 className="fp-heading">Findings &amp; Evidence</h2>
          <p className="fp-subheading">
            Issues detected across all analysis categories
          </p>
        </div>
        <div className="fp-header-stats">
          <div className="fp-stat">
            <span className="fp-stat-num">{counts.total}</span>
            <span className="fp-stat-label">Total findings</span>
          </div>
          <div className="fp-stat">
            <span className="fp-stat-num">{recommendations.length}</span>
            <span className="fp-stat-label">Recommendations</span>
          </div>
        </div>
      </div>

      {/* ── Filter bar ── */}
      {allFindings.length > 0 && (
        <FilterBar
          severityFilter={severityFilter}
          categoryFilter={categoryFilter}
          categories={categories}
          onSeverity={setSeverityFilter}
          onCategory={setCategoryFilter}
          counts={counts}
        />
      )}

      {/* ── Loading state ── */}
      {findingsLoading && (
        <div className="fp-loading">
          <span className="spinner" /> Loading findings…
        </div>
      )}

      {/* ── Empty state ── */}
      {!findingsLoading && allFindings.length === 0 && (
        <div className="fp-empty">
          <div className="fp-empty-icon">✓</div>
          <div className="fp-empty-title">No findings detected</div>
          <div className="fp-empty-sub">
            All analysis categories passed without issues.
          </div>
        </div>
      )}

      {/* ── Finding cards ── */}
      {!findingsLoading && visible.length > 0 && (
        <div className="fp-cards-list">
          {visible.map((f) => (
            <FindingCard key={f.finding_id} finding={f} />
          ))}
        </div>
      )}

      {/* ── No results after filter ── */}
      {!findingsLoading && allFindings.length > 0 && visible.length === 0 && (
        <div className="fp-empty">
          <div className="fp-empty-icon">🔍</div>
          <div className="fp-empty-title">No findings match the current filter</div>
        </div>
      )}

      {/* ── Recommendations ── */}
      <RecommendationList recommendations={recommendations} />
    </div>
  );
}
