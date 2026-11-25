export default function AiInsights({ health }) {
  const score = health?.overall_score ?? 0;
  const scores = health?.scores ?? {};
  const risk = health?.risk_level ?? "unknown";

  // Build dynamic insights from real data
  const lowScores = Object.entries(scores)
    .filter(([, v]) => v != null && v < 50)
    .sort(([, a], [, b]) => a - b)
    .slice(0, 2);

  const LABELS = {
    architecture: "architecture", test_coverage: "test coverage",
    documentation: "documentation", security: "security",
    code_complexity: "code complexity", dependency: "dependency health",
    git_activity: "git activity",
  };

  const concerns = lowScores.map(([k, v]) => `${LABELS[k] ?? k} (${v}%)`).join(" and ");

  return (
    <div className="panel ai-insights-panel">
      <div className="ai-insights-header">
        <h3 className="panel-title">AI Insights</h3>
        <div className="aws-badge">
          <span className="aws-text">aws</span>
          <span className="bedrock-text">Powered by Bedrock</span>
        </div>
      </div>

      <ul className="insights-list">
        <li>
          <span className="insight-check">✓</span>
          <span>
            The repository is{" "}
            <strong>{score >= 75 ? "highly" : score >= 50 ? "moderately" : "poorly"}</strong>{" "}
            maintainable ({score}/100).
            {concerns && ` Key concerns are ${concerns}.`}
          </span>
        </li>
        <li>
          <span className="insight-check">✓</span>
          <span>
            Overall maintenance risk is classified as{" "}
            <strong>{risk}</strong>.{" "}
            {risk === "high"
              ? "Immediate attention is recommended."
              : risk === "medium"
              ? "Monitor closely and address weak areas."
              : "Continue current practices to maintain quality."}
          </span>
        </li>
      </ul>

      {lowScores.length > 0 && (
        <>
          <p className="insights-hotspot-intro">
            Categories most likely to become maintenance hotspots:
          </p>
          <ol className="insights-hotspot-list">
            {lowScores.map(([key, val], i) => (
              <li key={key}>
                <span className="hotspot-num" data-idx={i}>{i + 1}</span>
                <span className="hotspot-label">{LABELS[key] ?? key}</span>
                <span className="hotspot-risk" style={{ color: "#ef4444" }}>
                  Risk: {val}%
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
