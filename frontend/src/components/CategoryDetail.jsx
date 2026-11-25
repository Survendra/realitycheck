import { useEffect, useRef } from "react";
import { CATEGORY_MAP } from "./categoryConfig";

// ─── helpers ────────────────────────────────────────────────────────────────

function scoreColor(score) {
  if (score == null) return "#475569";
  if (score >= 75) return "#22c55e";
  if (score >= 50) return "#f59e0b";
  return "#ef4444";
}

function scoreGrade(score) {
  if (score == null) return "N/A";
  if (score >= 75) return "Good";
  if (score >= 50) return "Fair";
  return "Poor";
}

function severityColor(sev) {
  switch ((sev || "").toUpperCase()) {
    case "CRITICAL": return "#ef4444";
    case "HIGH":     return "#f97316";
    case "MEDIUM":   return "#f59e0b";
    default:         return "#64748b";
  }
}

// ─── MetricRow ───────────────────────────────────────────────────────────────

function MetricRow({ label, value, description }) {
  if (value == null) return null;
  return (
    <div className="cd-metric-row">
      <div className="cd-metric-label">{label}</div>
      <div className="cd-metric-value">{value}</div>
      {description && (
        <div className="cd-metric-desc">{description}</div>
      )}
    </div>
  );
}

// ─── HotspotRow ──────────────────────────────────────────────────────────────

function HotspotRow({ label, severity }) {
  const color = severityColor(severity);
  return (
    <div className="cd-hotspot-row">
      <span
        className="cd-hotspot-sev"
        style={{ background: color + "22", color }}
      >
        {severity || "MEDIUM"}
      </span>
      <span className="cd-hotspot-label">{label}</span>
    </div>
  );
}

// ─── CategoryDetail ──────────────────────────────────────────────────────────

export default function CategoryDetail({ categoryKey, scores, metrics, onClose }) {
  const config = CATEGORY_MAP[categoryKey];
  const panelRef = useRef(null);

  // close on Escape
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // focus trap — move focus into panel on open
  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  if (!config) return null;

  const score = scores?.[categoryKey] ?? null;
  const color = scoreColor(score);
  const grade = scoreGrade(score);
  const pct   = score != null ? Math.min(100, Math.max(0, score)) : 0;

  // Resolve metric values from analysis.metrics
  const resolvedMetrics = config.metrics.map((m) => {
    const raw = metrics?.[m.key];
    const formatted = raw != null ? m.format(raw) : null;
    return { ...m, formatted };
  });

  // Hotspots
  const hotspots =
    config.hotspotsKey && metrics?.[config.hotspotsKey]
      ? metrics[config.hotspotsKey]
      : [];

  return (
    <>
      {/* backdrop */}
      <div
        className="cd-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* panel */}
      <div
        className="cd-panel"
        role="dialog"
        aria-modal="true"
        aria-label={`${config.label} detail`}
        ref={panelRef}
        tabIndex={-1}
      >
        {/* header */}
        <div className="cd-header">
          <div className="cd-header-left">
            <span className="cd-header-icon">{config.icon}</span>
            <div>
              <div className="cd-header-label">HEALTH CATEGORY</div>
              <h2 className="cd-header-title">{config.label}</h2>
            </div>
          </div>
          <button
            className="cd-close-btn"
            onClick={onClose}
            aria-label="Close detail panel"
          >
            ✕
          </button>
        </div>

        {/* score strip */}
        <div className="cd-score-strip">
          <div className="cd-score-left">
            <span className="cd-score-num" style={{ color }}>
              {score ?? "—"}
            </span>
            <span className="cd-score-denom">/100</span>
          </div>
          <div className="cd-score-right">
            <span
              className="cd-grade-badge"
              style={{ background: color + "22", color }}
            >
              {grade}
            </span>
            <div className="cd-score-bar-track">
              <div
                className="cd-score-bar-fill"
                style={{ width: `${pct}%`, background: color }}
              />
            </div>
          </div>
        </div>

        {/* description */}
        <p className="cd-description">{config.description}</p>

        {/* metrics */}
        <div className="cd-section">
          <h3 className="cd-section-title">Metrics</h3>
          <div className="cd-metrics-list">
            {resolvedMetrics.map((m) => (
              <MetricRow
                key={m.key}
                label={m.label}
                value={m.formatted}
                description={m.description}
              />
            ))}
            {resolvedMetrics.every((m) => m.formatted == null) && (
              <p className="cd-empty">No metric data available for this category.</p>
            )}
          </div>
        </div>

        {/* hotspots */}
        {hotspots.length > 0 && (
          <div className="cd-section">
            <h3 className="cd-section-title">
              Hotspots
              <span className="cd-section-count">{hotspots.length}</span>
            </h3>
            <div className="cd-hotspots-list">
              {hotspots.map((item, i) => (
                <HotspotRow
                  key={i}
                  label={config.hotspotLabel(item)}
                  severity={config.hotspotSeverity(item)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
