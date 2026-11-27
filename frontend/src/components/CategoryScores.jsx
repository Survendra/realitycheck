import { CATEGORIES } from "./categoryConfig";

function barColor(score) {
  if (score == null) return "#475569";
  if (score >= 75) return "#22c55e";
  if (score >= 50) return "#f59e0b";
  return "#ef4444";
}

function ScoreCard({ config, score, selected, onClick }) {
  const value = score ?? null;
  const color = barColor(value);
  const pct   = value != null ? Math.min(100, Math.max(0, value)) : 0;

  return (
    <button
      className={`cat-card${selected ? " cat-card--selected" : ""}`}
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${config.label}: ${value ?? "no score"} out of 100. Click to view details.`}
    >
      <div className="cat-card-top">
        <span className="cat-icon">{config.icon}</span>
        <div className="cat-info">
          <div className="cat-label">{config.label}</div>
          <div className="cat-score-row">
            <span className="cat-score" style={{ color }}>
              {value ?? "—"}
            </span>
            {value != null && (
              <span className="cat-score-denom">/100</span>
            )}
          </div>
        </div>
        <span className="cat-drill-hint" aria-hidden="true">›</span>
      </div>
      <div className="cat-bar-track">
        <div
          className="cat-bar-fill"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
    </button>
  );
}

export default function CategoryScores({ scores, selectedKey, onSelect, fullWidth = false }) {
  if (!scores) return null;

  return (
    <div className={`panel cat-scores-panel${fullWidth ? " cat-scores-panel--full" : ""}`}>
      <h3 className="panel-title">
        Category Scores
        <span className="cat-scores-hint">click a card for details</span>
      </h3>
      <div className="cat-grid">
        {CATEGORIES.map((config) => (
          <ScoreCard
            key={config.key}
            config={config}
            score={scores[config.key]}
            selected={selectedKey === config.key}
            onClick={() =>
              onSelect(selectedKey === config.key ? null : config.key)
            }
          />
        ))}
      </div>
    </div>
  );
}
