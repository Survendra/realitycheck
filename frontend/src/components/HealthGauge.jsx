/**
 * Semi-circle gauge. Arc sweeps left → right across the top.
 * viewBox is tall enough (0 0 180 110) so stroke caps aren't clipped.
 */
export default function HealthGauge({ score }) {
  const value = Math.min(100, Math.max(0, score ?? 0));

  const R = 68;
  const cx = 90;
  const cy = 86; // pushed down to give stroke room at the bottom

  // Start: left end of arc (180°), End: right end (0°)
  const startX = cx - R; // 22
  const startY = cy;     // 86
  const endX   = cx + R; // 158
  const endY   = cy;

  // Filled arc sweeps from left, clockwise by (value/100 * 180°)
  const sweepRad = (value / 100) * Math.PI;
  const fillAngle = Math.PI - sweepRad; // angle from positive-x axis
  const fillX = cx + R * Math.cos(fillAngle);
  const fillY = cy - R * Math.sin(fillAngle); // SVG y is flipped
  const largeArc = sweepRad > Math.PI ? 1 : 0;

  const color = value >= 75 ? "#22c55e" : value >= 50 ? "#f59e0b" : "#ef4444";
  const riskLabel = value >= 75 ? "Low Risk" : value >= 50 ? "Needs Attention" : "High Risk";

  return (
    <div className="gauge-wrap">
      <svg viewBox="0 0 180 110" className="gauge-svg">
        {/* track */}
        <path
          d={`M ${startX} ${startY} A ${R} ${R} 0 0 1 ${endX} ${endY}`}
          fill="none"
          stroke="#1e293b"
          strokeWidth="11"
          strokeLinecap="round"
        />
        {/* fill */}
        {value > 0 && (
          <path
            d={`M ${startX} ${startY} A ${R} ${R} 0 ${largeArc} 1 ${fillX} ${fillY}`}
            fill="none"
            stroke={color}
            strokeWidth="11"
            strokeLinecap="round"
          />
        )}
      </svg>

      <div className="gauge-center">
        <div className="gauge-score" style={{ color }}>
          {value}
          <span className="gauge-score-max">/100</span>
        </div>
        <div className="gauge-sublabel">Overall Health Score</div>
      </div>

      <div className="gauge-risk-badge" style={{ borderColor: color, color }}>
        {riskLabel}
      </div>
    </div>
  );
}
