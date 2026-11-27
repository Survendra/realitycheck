import { useEffect, useState } from "react";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "https://596j1m3n94.execute-api.us-east-1.amazonaws.com/prod";

export default function AiInsights({ health }) {
  const score = health?.overall_score ?? 0;
  const scores = health?.scores ?? {};
  const risk = health?.risk_level ?? "unknown";
  const [bedrockInsights, setBedrockInsights] = useState(null);

  useEffect(() => {
    if (!health) return;
    let cancelled = false;
    fetch(`${API_BASE_URL}/ai-insights`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ health }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.insights?.length) {
          setBedrockInsights(data.insights);
        }
      })
      .catch(() => { /* fallback to deterministic */ });
    return () => { cancelled = true; };
  }, [health]);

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
        {bedrockInsights ? (
          bedrockInsights.map((line, idx) => (
            <li key={idx}>
              <span className="insight-check">✓</span>
              <span>{line}</span>
            </li>
          ))
        ) : (
          <>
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
                {risk === "HIGH"
                  ? "Immediate attention is recommended."
                  : risk === "MEDIUM"
                  ? "Monitor closely and address weak areas."
                  : "Continue current practices to maintain quality."}
              </span>
            </li>
          </>
        )}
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
                  Risk: {100 - val}%
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
