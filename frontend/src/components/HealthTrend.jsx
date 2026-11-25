/**
 * SVG line chart for health score trend across recent analyses.
 * Y-axis dynamically clamps to [min-5, max+5] of actual scores.
 */
export default function HealthTrend({ analyses }) {
  const items = (analyses ?? [])
    .filter((a) => a.health?.overall_score != null && a.completed_at)
    .sort((a, b) => new Date(a.completed_at) - new Date(b.completed_at))
    .slice(-6);

  const W = 340;
  const H = 120;
  const PAD = { top: 12, right: 24, bottom: 28, left: 32 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  // Dynamic Y range from real data, with 10-point padding
  const scores = items.map((a) => a.health.overall_score);
  const rawMin = scores.length ? Math.min(...scores) : 0;
  const rawMax = scores.length ? Math.max(...scores) : 100;
  const minY = Math.max(0,   Math.floor((rawMin - 10) / 10) * 10);
  const maxY = Math.min(100, Math.ceil ((rawMax + 10) / 10) * 10);

  function toX(i) {
    return PAD.left + (i / Math.max(items.length - 1, 1)) * innerW;
  }
  function toY(s) {
    const clamped = Math.min(maxY, Math.max(minY, s));
    return PAD.top + (1 - (clamped - minY) / (maxY - minY)) * innerH;
  }

  const hasData = items.length >= 2;
  const polyline = hasData
    ? items.map((a, i) => `${toX(i)},${toY(a.health.overall_score)}`).join(" ")
    : "";

  // 4–5 evenly-spaced Y labels
  const step = Math.round((maxY - minY) / 4 / 10) * 10 || 10;
  const yLabels = [];
  for (let v = minY; v <= maxY; v += step) yLabels.push(v);

  const count = items.length;

  return (
    <div className="panel trend-panel">
      <div className="panel-header-row">
        <h3 className="panel-title">↗ Health Trend</h3>
        <span className="trend-range-badge">
          Last {count > 0 ? count : "—"} Analys{count === 1 ? "is" : "es"} ▾
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="trend-svg">
        {/* Y gridlines + labels */}
        {yLabels.map((v) => {
          const y = toY(v);
          return (
            <g key={v}>
              <line
                x1={PAD.left} y1={y}
                x2={W - PAD.right} y2={y}
                stroke="#1e293b" strokeWidth="1"
              />
              <text
                x={PAD.left - 5} y={y + 4}
                fontSize="9" fill="#475569" textAnchor="end"
              >{v}</text>
            </g>
          );
        })}

        {hasData ? (
          <>
            {/* Line */}
            <polyline
              points={polyline}
              fill="none"
              stroke="#818cf8"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Dots */}
            {items.map((a, i) => {
              const x = toX(i);
              const y = toY(a.health.overall_score);
              const isLast = i === items.length - 1;
              return (
                <g key={a.analysis_id}>
                  <circle
                    cx={x} cy={y}
                    r={isLast ? 5 : 3.5}
                    fill={isLast ? "#818cf8" : "#334155"}
                    stroke="#818cf8" strokeWidth="1.5"
                  />
                  {isLast && (
                    <text x={x + 8} y={y + 4} fontSize="10" fill="#f8fafc" fontWeight="700">
                      {a.health.overall_score}
                    </text>
                  )}
                </g>
              );
            })}
            {/* X axis date labels */}
            {items.map((a, i) => {
              const x = toX(i);
              const d = new Date(a.completed_at);
              const lbl = `${d.toLocaleString("en-US", { month: "short" })} ${d.getDate()}`;
              return (
                <text
                  key={a.analysis_id + "_x"}
                  x={x} y={H - 6}
                  fontSize="9" fill="#475569" textAnchor="middle"
                >{lbl}</text>
              );
            })}
          </>
        ) : (
          <text x={W / 2} y={H / 2} fontSize="11" fill="#475569" textAnchor="middle">
            {count === 1 ? "Run one more analysis to see the trend" : "No completed analyses yet"}
          </text>
        )}
      </svg>
    </div>
  );
}
