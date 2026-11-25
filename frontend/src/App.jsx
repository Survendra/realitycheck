import { useCallback, useEffect, useState } from "react";
import "./App.css";

import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import TabBar from "./components/TabBar";
import InputPage from "./components/InputPage";
import HealthGauge from "./components/HealthGauge";
import CategoryScores from "./components/CategoryScores";
import CategoryDetail from "./components/CategoryDetail";
import AiInsights from "./components/AiInsights";
import HealthTrend from "./components/HealthTrend";
import RecentAnalyses from "./components/RecentAnalyses";
import FindingsPanel from "./components/FindingsPanel";

const API_BASE_URL =
  "https://596j1m3n94.execute-api.us-east-1.amazonaws.com/prod";

export default function App() {
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [repository, setRepository] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [analyses, setAnalyses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("Overview");
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [findings, setFindings] = useState([]);
  const [findingsLoading, setFindingsLoading] = useState(false);

  // Stable upsert — uses functional updater so the effect closure never goes stale
  const upsertAnalysis = useCallback((a) => {
    setAnalyses((prev) => {
      const exists = prev.some((x) => x.analysis_id === a.analysis_id);
      if (exists) {
        return prev.map((x) => (x.analysis_id === a.analysis_id ? a : x));
      }
      return [a, ...prev];
    });
  }, []);

  /* ── Register repository ── */
  async function analyzeRepository() {
    if (!repositoryUrl.trim()) {
      setError("Enter a GitHub repository URL.");
      return;
    }
    setLoading(true);
    setError("");
    setRepository(null);
    setAnalysis(null);

    try {
      const res = await fetch(`${API_BASE_URL}/repositories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository_url: repositoryUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to register repository.");
      setRepository(data.repository);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  /* ── Start / re-run analysis ── */
  async function startAnalysis() {
    if (!repository?.repository_id) return;
    setLoading(true);
    setError("");
    // Clear the current analysis so the in-progress banner shows
    // and the stale completed dashboard is hidden during the new run
    setAnalysis(null);
    setSelectedCategory(null);
    setFindings([]);

    try {
      const res = await fetch(`${API_BASE_URL}/analyses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository_id: repository.repository_id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to start analysis.");
      setAnalysis(data.analysis);
      upsertAnalysis(data.analysis);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  /* ── Poll until terminal state ── */
  useEffect(() => {
    if (!analysis?.analysis_id) return;
    if (analysis.status === "COMPLETED" || analysis.status === "FAILED") return;

    const id = setInterval(async () => {
      try {
        const res = await fetch(
          `${API_BASE_URL}/analyses/${analysis.analysis_id}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Unable to fetch analysis.");
        setAnalysis(data.analysis);
        upsertAnalysis(data.analysis);
      } catch (err) {
        setError(err.message);
      }
    }, 3000);

    return () => clearInterval(id);
  }, [analysis?.analysis_id, analysis?.status, upsertAnalysis]);

  const isCompleted = analysis?.status === "COMPLETED";
  const isInProgress =
    analysis && !isCompleted && analysis.status !== "FAILED";
  const health = isCompleted ? analysis?.health : null;

  /* ── Fetch findings when analysis completes ── */
  useEffect(() => {
    if (!isCompleted || !analysis?.analysis_id) return;
    let cancelled = false;
    fetch(`${API_BASE_URL}/analyses/${analysis.analysis_id}/findings`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) {
          setFindingsLoading(false);
          setFindings(data.findings ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFindingsLoading(false);
          setFindings([]);
        }
      });
    return () => { cancelled = true; };
  }, [isCompleted, analysis?.analysis_id]);

  /* ── No repository yet — show landing ── */
  if (!repository) {
    return (
      <div className="shell">
        <Sidebar />
        <div className="main-col">
          <InputPage
            repositoryUrl={repositoryUrl}
            onChange={setRepositoryUrl}
            onSubmit={analyzeRepository}
            loading={loading}
            error={error}
          />
        </div>
      </div>
    );
  }

  /* ── Repository registered — show dashboard ── */
  return (
    <div className="shell">
      <Sidebar />

      <div className="main-col">
        <Topbar
          repository={repository}
          analysis={analysis}
          onAnalyze={startAnalysis}
          analyzing={loading || isInProgress}
        />

        {error && <div className="dashboard-error">{error}</div>}

        <TabBar active={activeTab} onChange={setActiveTab} />

        <div className="dashboard-body">

          {/* ── In-progress banner ── */}
          {isInProgress && (
            <div className="analysis-progress-banner">
              <span className="spinner" />
              Analyzing repository… ({analysis.status})
            </div>
          )}

          {/* ── Failed state ── */}
          {analysis?.status === "FAILED" && (
            <div className="dashboard-error">
              Analysis failed. Please try again.
            </div>
          )}

          {/* ── No analysis started yet ── */}
          {!analysis && !loading && activeTab === "Overview" && (
            <div className="no-analysis-cta">
              <div className="cta-icon">⚡</div>
              <p>No analysis run yet for this repository.</p>
              <button
                className="analyze-btn"
                onClick={startAnalysis}
                disabled={loading}
              >
                ▶ Run First Analysis
              </button>
            </div>
          )}

          {/* ── Tab: Overview — completed dashboard ── */}
          {activeTab === "Overview" && isCompleted && health && (
            <>
              {/* Row 1 */}
              <div className="dash-row dash-row-3">
                <div className="panel health-panel">
                  <div className="panel-header-row">
                    <h3 className="panel-title">
                      Repository Health{" "}
                      <span className="info-icon">ⓘ</span>
                    </h3>
                  </div>
                  <HealthGauge score={health.overall_score} />
                </div>

                <CategoryScores
                  scores={health.scores}
                  selectedKey={selectedCategory}
                  onSelect={setSelectedCategory}
                />

                <AiInsights health={health} />
              </div>

              {/* Row 2 */}
              <div className="dash-row dash-row-2">
                <HealthTrend analyses={analyses} />
                <RecentAnalyses analyses={analyses} />
              </div>

              {/* Row 3: Findings & Evidence */}
              <FindingsPanel
                health={health}
                metrics={analysis.metrics}
                findings={findings}
                findingsLoading={findingsLoading}
              />
            </>
          )}

          {/* ── Category drill-down (rendered outside flow, inside dashboard-body) ── */}
          {activeTab === "Overview" && isCompleted && health && selectedCategory && (
            <CategoryDetail
              categoryKey={selectedCategory}
              scores={health.scores}
              metrics={analysis.metrics}
              onClose={() => setSelectedCategory(null)}
            />
          )}

          {/* ── Other tabs: placeholder ── */}
          {activeTab !== "Overview" && (
            <div className="tab-placeholder">
              <div className="tab-placeholder-icon">🚧</div>
              <h3>{activeTab}</h3>
              <p>This section is coming soon.</p>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
