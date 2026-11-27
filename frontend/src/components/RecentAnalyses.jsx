function scoreColor(score) {
  if (score >= 75) return "#22c55e";
  if (score >= 50) return "#f59e0b";
  return "#ef4444";
}

export default function RecentAnalyses({ analyses, onViewHistory }) {
  const items = analyses ?? [];

  return (
    <div className="panel recent-analyses-panel">
      <div className="panel-header-row">
        <h3 className="panel-title">🕐 Recent Analyses</h3>
      </div>

      {items.length === 0 ? (
        <p className="empty-state">No analyses yet.</p>
      ) : (
        <ul className="recent-list">
          {items.slice(0, 4).map((a) => {
            const score = a.health?.overall_score ?? null;
            const color = score != null ? scoreColor(score) : "#475569";
            const ts = a.completed_at || a.updated_at || a.created_at;
            const date = ts
              ? new Date(ts).toLocaleString("en-US", {
                  month: "short", day: "numeric", year: "numeric",
                  hour: "numeric", minute: "2-digit",
                })
              : a.status === "COMPLETED"
              ? "Completed"
              : a.status === "FAILED"
              ? "Failed"
              : "In progress";

            return (
              <li key={a.analysis_id} className="recent-item">
                <span className="recent-status-dot" style={{ background: color }} />
                <span className="recent-date">{date}</span>
                {score != null && (
                  <span className="recent-score-pill" style={{ background: color + "22", color }}>
                    {score}/100
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <button
        className="view-history-link"
        onClick={onViewHistory}
        disabled={!onViewHistory}
        style={{ cursor: onViewHistory ? "pointer" : "default" }}
      >
        View Analysis History →
      </button>
    </div>
  );
}
