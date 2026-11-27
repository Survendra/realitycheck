import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";

import { useAuth }        from "./auth/useAuth";
import Sidebar            from "./components/Sidebar";
import Topbar             from "./components/Topbar";
import TabBar             from "./components/TabBar";
import LoginPage          from "./components/LoginPage";
import InputPage          from "./components/InputPage";
import HealthGauge        from "./components/HealthGauge";
import CategoryScores     from "./components/CategoryScores";
import CategoryDetail     from "./components/CategoryDetail";
import AiInsights         from "./components/AiInsights";
import AiSummary          from "./components/AiSummary";
import HealthTrend        from "./components/HealthTrend";
import RecentAnalyses     from "./components/RecentAnalyses";
import FindingsPanel      from "./components/FindingsPanel";
import HotspotsSection    from "./components/HotspotsSection";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "https://596j1m3n94.execute-api.us-east-1.amazonaws.com/prod";

/* ── SectionAnchor ─────────────────────────────────────────────────────────── */
function SectionAnchor({ id, label, badge }) {
  return (
    <div className="section-anchor" id={id}>
      <div className="section-anchor-line" />
      <div className="section-anchor-label">
        {label}
        {badge != null && (
          <span className="section-anchor-badge">{badge}</span>
        )}
      </div>
      <div className="section-anchor-line" />
    </div>
  );
}

/* ── App ───────────────────────────────────────────────────────────────────── */
export default function App() {
  const { user, loading: authLoading, signOut } = useAuth();

  const [repositoryUrl,  setRepositoryUrl]  = useState("");
  const [repository,     setRepository]     = useState(() => {
    try { return JSON.parse(localStorage.getItem("rc_active_repo")) || null; } catch { return null; }
  });
  const [analysis,       setAnalysis]       = useState(() => {
    try { return JSON.parse(localStorage.getItem("rc_active_analysis")) || null; } catch { return null; }
  });
  const [analyses,       setAnalyses]       = useState(() => {
    try { return JSON.parse(localStorage.getItem("rc_analyses_history")) || []; } catch { return []; }
  });
  const [loading,        setLoading]        = useState(false);
  const [error,          setError]          = useState("");
  const [activeTab,      setActiveTab]      = useState("overview");
  const [activeNav,      setActiveNav]      = useState("dashboard");
  const [repositories,   setRepositories]   = useState([]);
  const [reposLoading,   setReposLoading]   = useState(false);
  const [prEnabled,      setPrEnabled]      = useState(true);
  const [prMinScore,     setPrMinScore]     = useState(70);
  const [prBlockCrit,    setPrBlockCrit]    = useState(true);
  const [prCopied,       setPrCopied]       = useState(false);
  const [prEvents,       setPrEvents]       = useState([]);
  const [prLoading,      setPrLoading]      = useState(false);
  const [repoFiles,      setRepoFiles]      = useState([]);
  const [filesLoading,   setFilesLoading]   = useState(false);
  const [fileFilter,     setFileFilter]     = useState("");
  const [selectedFile,   setSelectedFile]   = useState(null);
  const [fileContent,    setFileContent]    = useState("");
  const [fileLoading,    setFileLoading]    = useState(false);
  const [chatMessages,   setChatMessages]   = useState([]);
  const [chatInput,      setChatInput]      = useState("");
  const [chatLoading,    setChatLoading]    = useState(false);
  const [chatOpen,       setChatOpen]       = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [findings,       setFindings]       = useState([]);
  const [findingsLoading, setFindingsLoading] = useState(false);

  const bodyRef = useRef(null);
  const fileViewerRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chatMessages, chatLoading]);

  useEffect(() => {
    try {
      if (repository) localStorage.setItem("rc_active_repo", JSON.stringify(repository));
      else localStorage.removeItem("rc_active_repo");
    } catch { /* ignore */ }
  }, [repository]);

  useEffect(() => {
    try {
      if (analysis) localStorage.setItem("rc_active_analysis", JSON.stringify(analysis));
      else localStorage.removeItem("rc_active_analysis");
    } catch { /* ignore */ }
  }, [analysis]);

  useEffect(() => {
    try {
      localStorage.setItem("rc_analyses_history", JSON.stringify(analyses));
    } catch { /* ignore */ }
  }, [analyses]);

  /* ── stable upsert ── */
  const upsertAnalysis = useCallback((a) => {
    setAnalyses((prev) => {
      const exists = prev.some((x) => x.analysis_id === a.analysis_id);
      if (exists) return prev.map((x) => (x.analysis_id === a.analysis_id ? a : x));
      return [a, ...prev];
    });
  }, []);

  /* ── register repository ── */
  function validateGitHubUrl(url) {
    try {
      const u = new URL(url.trim());
      if (u.hostname !== "github.com") return "Only github.com repositories are supported.";
      const parts = u.pathname.replace(/^\//, "").replace(/\.git$/, "").split("/");
      if (parts.length < 2 || !parts[0] || !parts[1]) return "URL must be in the form https://github.com/owner/repository.";
      return null;
    } catch {
      return "Enter a valid GitHub repository URL (e.g. https://github.com/owner/repo).";
    }
  }

  async function analyzeRepository() {
    const urlError = validateGitHubUrl(repositoryUrl);
    if (urlError) { setError(urlError); return; }
    setLoading(true); setError(""); setRepository(null); setAnalysis(null);
    setSelectedCategory(null); setFindings([]); setRepoFiles([]);
    setSelectedFile(null); setFileContent(""); setChatMessages([]);
    setActiveTab("overview");
    try {
      const res  = await fetch(`${API_BASE_URL}/repositories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository_url: repositoryUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to register repository.");
      setRepository(data.repository);
    } catch (err) { setError(err.message); }
    finally       { setLoading(false); }
  }

  /* ── start / re-run analysis ── */
  async function startAnalysis() {
    if (!repository?.repository_id) return;
    setLoading(true); setError(""); setAnalysis(null);
    setSelectedCategory(null); setFindings([]);
    try {
      const res  = await fetch(`${API_BASE_URL}/analyses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository_id: repository.repository_id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to start analysis.");
      setAnalysis(data.analysis);
      upsertAnalysis(data.analysis);
    } catch (err) { setError(err.message); }
    finally       { setLoading(false); }
  }

  /* ── poll until terminal state ── */
  useEffect(() => {
    if (!analysis?.analysis_id) return;
    if (analysis.status === "COMPLETED" || analysis.status === "FAILED") return;
    const id = setInterval(async () => {
      try {
        const res  = await fetch(`${API_BASE_URL}/analyses/${analysis.analysis_id}`);
        const data = await res.json();
        if (!res.ok) return; // silent — keep polling; don't surface transient errors
        setAnalysis(data.analysis);
        upsertAnalysis(data.analysis);
      } catch {
        // network blip — keep polling silently
      }
    }, 3000);
    return () => clearInterval(id);
  }, [analysis?.analysis_id, analysis?.status, upsertAnalysis]);

  const isCompleted  = analysis?.status === "COMPLETED";
  const isInProgress = analysis && !isCompleted && analysis.status !== "FAILED";
  const health       = isCompleted ? analysis?.health : null;

  /* ── fetch findings on completion ── */
  useEffect(() => {
    if (!isCompleted || !analysis?.analysis_id) return;
    let cancelled = false;
    const loadFindings = async () => {
      setFindingsLoading(true);
      try {
        const r = await fetch(`${API_BASE_URL}/analyses/${analysis.analysis_id}/findings`);
        const data = await r.json();
        if (!cancelled) setFindings(data.findings ?? []);
      } catch {
        if (!cancelled) setFindings([]);
      } finally {
        if (!cancelled) setFindingsLoading(false);
      }
    };
    loadFindings();
    return () => { cancelled = true; };
  }, [isCompleted, analysis?.analysis_id]);

  function handleResetRepository() {
    setRepository(null);
    setAnalysis(null);
    setError("");
    setSelectedCategory(null);
    setFindings([]);
    setRepoFiles([]);
    setSelectedFile(null);
    setFileContent("");
    setActiveTab("overview");
    setActiveNav("dashboard");
  }

  async function handleSelectNav(navId) {
    setActiveNav(navId);
    if (navId === "repositories") {
      setReposLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/repositories`);
        const data = await res.json();
        if (res.ok) setRepositories(data.repositories ?? []);
      } catch {
        // ignore
      } finally {
        setReposLoading(false);
      }
    }
    if (navId === "pr") {
      setPrLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/webhooks/github`);
        const data = await res.json();
        if (res.ok) setPrEvents(data.events ?? []);
      } catch {
        // ignore
      } finally {
        setPrLoading(false);
      }
    }
  }

  /* ── tab change: scroll to top of body ── */
  function handleTabChange(id) {
    setActiveTab(id);
    bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    if (id === "files" && repository && repoFiles.length === 0) {
      let owner = repository.owner;
      let name = repository.repository_name;
      if ((!owner || !name) && repository.repository_url) {
        try {
          const parts = new URL(repository.repository_url).pathname.replace(/^\//, "").replace(/\.git$/, "").split("/");
          if (parts.length >= 2) { owner = parts[0]; name = parts[1]; }
        } catch { /* ignore */ }
      }
      if (owner && name) {
        setFilesLoading(true);
        fetch(`https://api.github.com/repos/${owner}/${name}/git/trees/HEAD?recursive=1`)
          .then((r) => r.json())
          .then((data) => setRepoFiles((data.tree ?? []).filter((f) => f.type === "blob")))
          .catch(() => setRepoFiles([]))
          .finally(() => setFilesLoading(false));
      }
    }
  }

  async function handleOpenFile(filePath) {
    let owner = repository?.owner;
    let name = repository?.repository_name;
    if ((!owner || !name) && repository?.repository_url) {
      try {
        const parts = new URL(repository.repository_url).pathname.replace(/^\//, "").replace(/\.git$/, "").split("/");
        if (parts.length >= 2) { owner = parts[0]; name = parts[1]; }
      } catch { /* ignore */ }
    }
    if (!owner || !name) return;
    setSelectedFile(filePath);
    setFileContent("");
    setFileLoading(true);
    setTimeout(() => fileViewerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    try {
      const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
      const res = await fetch(`https://api.github.com/repos/${owner}/${name}/contents/${encodedPath}`, {
        headers: { Accept: "application/vnd.github.raw+json" },
      });
      if (!res.ok) throw new Error(`Unable to load file (${res.status})`);
      const text = await res.text();
      setFileContent(text);
    } catch (err) {
      setFileContent(`Error: ${err.message}`);
    } finally {
      setFileLoading(false);
    }
  }

  async function handleSendChat(presetText) {
    const text = (presetText ?? chatInput).trim();
    if (!text || chatLoading) return;
    const nextHistory = [...chatMessages, { role: "user", text }];
    setChatMessages(nextHistory);
    if (!presetText) setChatInput("");
    setChatLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          repository,
          health,
          findings: findings.slice(0, 15),
          history: chatMessages.slice(-6),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chat request failed");
      setChatMessages([...nextHistory, { role: "assistant", text: data.reply }]);
    } catch (err) {
      setChatMessages([...nextHistory, { role: "assistant", text: `Error: ${err.message}` }]);
    } finally {
      setChatLoading(false);
    }
  }

  /* ── section visibility helpers ── */
  const show = (id) => {
    if (!isCompleted || !health) return false;
    return activeTab === id;
  };

  const findingCount     = findings.length;
  const hotspotCount     = health?.hotspots?.length     ?? 0;
  const recommendCount   = health?.recommendations?.length ?? 0;

  /* ── auth gate ── */
  if (authLoading) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-inner">
          <div className="auth-logo-icon">RC</div>
          <span className="spinner" />
          <span className="auth-loading-text">Loading…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  /* ── landing page ── */
  if (!repository && activeNav === "dashboard") {
    return (
      <div className="shell">
        <Sidebar activeNav={activeNav} onSelectNav={handleSelectNav} />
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

  /* ── dashboard & sidebar views ── */
  return (
    <div className="shell">
      <Sidebar activeNav={activeNav} onSelectNav={handleSelectNav} />

      <div className="main-col">
        <Topbar
          repository={repository}
          analysis={analysis}
          onAnalyze={startAnalysis}
          analyzing={loading || isInProgress}
          user={user}
          onSignOut={signOut}
          onResetRepo={handleResetRepository}
        />

        {error && <div className="dashboard-error">{error}</div>}

        {activeNav === "repositories" && (
          <div className="dashboard-body">
            <div className="panel">
              <div className="panel-header-row">
                <h3 className="panel-title">Registered Repositories</h3>
                <button className="analyze-btn" onClick={handleResetRepository}>+ Add Repository</button>
              </div>
              {reposLoading ? (
                <p className="empty-state">Loading repositories…</p>
              ) : repositories.length === 0 ? (
                <p className="empty-state">No repositories registered yet.</p>
              ) : (
                <ul className="recent-list" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {Array.from(
                    new Map(repositories.map((r) => [r.repository_url || r.repository_id, r])).values()
                  ).map((repo) => {
                    let label = repo.owner && repo.repository_name ? `${repo.owner}/${repo.repository_name}` : "";
                    if (!label && repo.repository_url) {
                      try {
                        const parts = new URL(repo.repository_url).pathname.replace(/^\//, "").replace(/\.git$/, "").split("/");
                        if (parts.length >= 2) label = `${parts[0]}/${parts[1]}`;
                      } catch { /* ignore */ }
                    }
                    label = label || repo.repository_url || "Repository";
                    return (
                      <li
                        key={repo.repository_id}
                        className="recent-item"
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "12px 14px",
                          background: "#f8fafc",
                          border: "1px solid #e2e8f0",
                          borderRadius: "10px",
                        }}
                      >
                        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                          <span style={{ fontWeight: 600, color: "#0f172a", fontSize: "14px" }}>{label}</span>
                          <span style={{ color: "#64748b", fontSize: "12px" }}>{repo.repository_url}</span>
                        </div>
                        <button
                          className="analyze-btn"
                          onClick={() => {
                            setRepository(repo);
                            setAnalysis(null);
                            setError("");
                            setSelectedCategory(null);
                            setFindings([]);
                            setRepoFiles([]);
                            setSelectedFile(null);
                            setFileContent("");
                            setChatMessages([]);
                            setActiveTab("overview");
                            setActiveNav("dashboard");
                          }}
                        >
                          Open
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {activeNav === "analyses" && (
          <div className="dashboard-body">
            <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div className="panel-header-row">
                <div>
                  <h3 className="panel-title">Analyses History</h3>
                  <p style={{ color: "#64748b", fontSize: "13px", marginTop: "4px" }}>
                    Recent repository analyses run in this session.
                  </p>
                </div>
              </div>
              {analyses.length === 0 ? (
                <p className="empty-state">No analyses run in this session yet.</p>
              ) : (
                <ul className="recent-list" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {analyses.map((a) => {
                    const score = a.health?.overall_score ?? null;
                    const isDone = a.status === "COMPLETED";
                    const isFail = a.status === "FAILED";
                    const statusBg = isDone ? "#dcfce7" : isFail ? "#fee2e2" : "#eef2ff";
                    const statusColor = isDone ? "#166534" : isFail ? "#b91c1c" : "#4338ca";
                    const ts = a.completed_at || a.updated_at || a.created_at;
                    const dateStr = ts
                      ? new Date(ts).toLocaleString("en-US", {
                          month: "short", day: "numeric", year: "numeric",
                          hour: "numeric", minute: "2-digit",
                        })
                      : isDone
                      ? "Completed"
                      : isFail
                      ? "Failed"
                      : "In progress";

                    return (
                      <li
                        key={a.analysis_id}
                        className="recent-item"
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "12px 16px",
                          background: "#f8fafc",
                          border: "1px solid #e2e8f0",
                          borderRadius: "10px",
                          gap: "12px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                          <span style={{ background: statusBg, color: statusColor, fontSize: "11px", fontWeight: 700, padding: "4px 10px", borderRadius: "999px" }}>
                            {a.status}
                          </span>
                          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                            <span style={{ fontWeight: 600, color: "#0f172a", fontSize: "14px" }}>{dateStr}</span>
                            <span style={{ color: "#64748b", fontSize: "12px", fontFamily: "monospace" }}>
                              ID: {a.analysis_id.slice(0, 8)}…
                            </span>
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                          {score != null && (
                            <span style={{ fontWeight: 700, fontSize: "13px", color: "#0f172a", background: "#ffffff", border: "1px solid #e2e8f0", padding: "5px 10px", borderRadius: "8px" }}>
                              {score}/100
                            </span>
                          )}
                          <button
                            className="analyze-btn"
                            onClick={() => {
                              setAnalysis(a);
                              setActiveNav("dashboard");
                            }}
                          >
                            View
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {activeNav === "pr" && (
          <div className="dashboard-body">
            <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "760px" }}>
              <div className="panel-header-row" style={{ borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
                <div>
                  <h3 className="panel-title" style={{ fontSize: "18px" }}>PR Monitoring</h3>
                  <p style={{ color: "#64748b", fontSize: "13px", marginTop: "4px" }}>
                    Automatically check incoming Pull Requests for health regressions and security risks.
                  </p>
                </div>
                <span style={{ background: prEnabled ? "#dcfce7" : "#f1f5f9", color: prEnabled ? "#166534" : "#475569", fontSize: "12px", fontWeight: 700, padding: "4px 10px", borderRadius: "999px" }}>
                  {prEnabled ? "Active" : "Paused"}
                </span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "14px 16px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}>
                  <span style={{ fontSize: "14px", fontWeight: 600, color: "#0f172a" }}>Enable PR Checks</span>
                  <input type="checkbox" checked={prEnabled} onChange={(e) => setPrEnabled(e.target.checked)} />
                </label>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #e2e8f0", paddingTop: "10px" }}>
                  <span style={{ fontSize: "13px", color: "#475569" }}>Minimum Health Score Gate</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={prMinScore}
                    onChange={(e) => setPrMinScore(Number(e.target.value))}
                    style={{
                      flex: "0 0 76px",
                      width: "76px",
                      padding: "6px 10px",
                      textAlign: "center",
                      background: "#ffffff",
                      border: "1px solid #cbd5e1",
                      borderRadius: "8px",
                      color: "#0f172a",
                      fontWeight: 600,
                    }}
                  />
                </label>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #e2e8f0", paddingTop: "10px", cursor: "pointer" }}>
                  <span style={{ fontSize: "13px", color: "#475569" }}>Block merge on Critical Security findings</span>
                  <input type="checkbox" checked={prBlockCrit} onChange={(e) => setPrBlockCrit(e.target.checked)} />
                </label>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "14px 16px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748b" }}>
                  GitHub Webhook Endpoint
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <code style={{ flex: 1, fontSize: "12px", background: "#eef2ff", color: "#4338ca", padding: "8px 10px", borderRadius: "8px", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {API_BASE_URL}/webhooks/github
                  </code>
                  <button
                    type="button"
                    className="analyze-btn"
                    onClick={() => {
                      navigator.clipboard?.writeText(`${API_BASE_URL}/webhooks/github`);
                      setPrCopied(true);
                      setTimeout(() => setPrCopied(false), 2000);
                    }}
                  >
                    {prCopied ? "Copied!" : "Copy"}
                  </button>
                </div>
                <span style={{ fontSize: "12px", color: "#64748b" }}>
                  {repository
                    ? `Configured for ${repository.owner || ""}/${repository.repository_name || repository.repository_url} (events: pull_request).`
                    : "Select a repository from Repositories to link webhook events."}
                </span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748b" }}>
                    Recent Pull Requests
                  </span>
                  <button
                    type="button"
                    className="topbar-signout-btn"
                    onClick={() => handleSelectNav("pr")}
                    style={{ fontSize: "12px", padding: "4px 10px" }}
                  >
                    Refresh
                  </button>
                </div>
                {prLoading ? (
                  <p className="empty-state">Loading PR events…</p>
                ) : prEvents.length === 0 ? (
                  <p className="empty-state">No Pull Request events received yet. Open a PR on GitHub to see it here.</p>
                ) : (
                  <ul className="recent-list" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {prEvents.map((ev) => (
                      <li
                        key={ev.analysis_id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "12px 14px",
                          background: "#f8fafc",
                          border: "1px solid #e2e8f0",
                          borderRadius: "10px",
                          gap: "12px",
                        }}
                      >
                        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                          <span style={{ fontWeight: 600, color: "#0f172a", fontSize: "14px" }}>
                            #{ev.pr_number} {ev.pr_title || "Pull Request"}
                          </span>
                          <span style={{ color: "#64748b", fontSize: "12px" }}>
                            {ev.action} by {ev.author || "unknown"} • {ev.created_at ? new Date(ev.created_at).toLocaleString() : ""}
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ background: "#eef2ff", color: "#4338ca", fontSize: "11px", fontWeight: 700, padding: "4px 8px", borderRadius: "999px" }}>
                            {ev.status || "QUEUED"}
                          </span>
                          {ev.pr_url && (
                            <a href={ev.pr_url} target="_blank" rel="noreferrer" className="analyze-btn" style={{ textDecoration: "none", fontSize: "12px", padding: "6px 10px" }}>
                              Open PR ↗
                            </a>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {activeNav === "reports" && (
          <div className="dashboard-body">
            <div className="panel">
              <div className="panel-header-row">
                <h3 className="panel-title">Health Reports</h3>
                {isCompleted && health && (
                  <button
                    className="analyze-btn"
                    onClick={() => {
                      const blob = new Blob([JSON.stringify({ repository, analysis }, null, 2)], { type: "application/json" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `${repository?.repository_name || "realitycheck"}-report.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Export JSON Report
                  </button>
                )}
              </div>
              {isCompleted && health ? (
                <p className="empty-state">
                  Report ready for <strong>{repository?.owner}/{repository?.repository_name}</strong> — Overall Score: <strong>{health.overall_score}/100</strong> ({health.risk_level}).
                </p>
              ) : (
                <p className="empty-state">Run and complete an analysis to generate an exportable report.</p>
              )}
            </div>
          </div>
        )}

        {activeNav === "settings" && (
          <div className="dashboard-body">
            <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "720px" }}>
              <div className="panel-header-row" style={{ borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
                <div>
                  <h3 className="panel-title" style={{ fontSize: "18px" }}>Settings</h3>
                  <p style={{ color: "#64748b", fontSize: "13px", marginTop: "4px" }}>
                    Manage your account, authentication, and workspace configuration.
                  </p>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748b" }}>
                  Account
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 16px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    <span style={{ fontWeight: 600, color: "#0f172a", fontSize: "14px" }}>{user?.email || "Authenticated User"}</span>
                    <span style={{ color: "#64748b", fontSize: "12px" }}>Signed in via AWS Cognito</span>
                  </div>
                  {signOut && (
                    <button className="topbar-signout-btn" onClick={signOut} style={{ padding: "8px 14px", fontWeight: 600 }}>
                      Sign out
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748b" }}>
                  Workspace &amp; API
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "14px 16px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
                    <span style={{ fontSize: "13px", fontWeight: 500, color: "#475569" }}>API Endpoint</span>
                    <code style={{ fontSize: "12px", background: "#eef2ff", color: "#4338ca", padding: "4px 8px", borderRadius: "6px" }}>{API_BASE_URL}</code>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", borderTop: "1px solid #e2e8f0", paddingTop: "10px" }}>
                    <span style={{ fontSize: "13px", fontWeight: 500, color: "#475569" }}>Session Analyses</span>
                    <span style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}>{analyses.length}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeNav === "dashboard" && (
          <>
            <TabBar
              active={activeTab}
              onChange={handleTabChange}
              disabled={!isCompleted && !isInProgress}
            />

            <div className="dashboard-body" ref={bodyRef}>

          {/* ── in-progress ── */}
          {isInProgress && (
            <div className="analysis-progress-banner">
              <span className="spinner" />
              <div>
                <div className="progress-title">Analyzing repository…</div>
                <div className="progress-sub">Status: {analysis.status}</div>
              </div>
            </div>
          )}

          {/* ── failed ── */}
          {analysis?.status === "FAILED" && (
            <div className="dashboard-error">
              Analysis failed{analysis?.error || analysis?.error_message ? `: ${analysis.error || analysis.error_message}` : ". Please try again."}
            </div>
          )}

          {/* ── no analysis yet ── */}
          {!analysis && !loading && (
            <div className="no-analysis-cta">
              <div className="cta-icon">⚡</div>
              <p className="cta-title">No analysis run yet</p>
              <p className="cta-sub">
                Run an analysis to see health scores, findings, and recommendations.
              </p>
              <button className="analyze-btn" onClick={startAnalysis} disabled={loading}>
                ▶ Run First Analysis
              </button>
            </div>
          )}

          {/* ══════════════════════════════════════════
              COMPLETED DASHBOARD
              ══════════════════════════════════════════ */}
          {isCompleted && health && (
            <>
              {/* ── SECTION: Overview ─────────────────────────── */}
              {show("overview") && (
                <section className="dash-section" id="sec-overview">
                  {activeTab !== "overview" && (
                    <SectionAnchor id="sec-overview" label="Overview" />
                  )}
                  <div className="dash-row dash-row-3">
                    <div className="panel health-panel">
                      <div className="panel-header-row">
                        <h3 className="panel-title">
                          Repository Health
                          <span className="info-icon" title="Weighted score across all categories">ⓘ</span>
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

                  <div className="dash-row dash-row-2">
                    <HealthTrend analyses={analyses} />
                    <RecentAnalyses analyses={analyses} onViewHistory={() => setActiveNav("analyses")} />
                  </div>
                </section>
              )}

              {/* ── SECTION: Health Categories ────────────────── */}
              {show("categories") && (
                <section className="dash-section" id="sec-categories">
                  <SectionAnchor id="sec-categories" label="Health Categories" />
                  <CategoryScores
                    scores={health.scores}
                    selectedKey={selectedCategory}
                    onSelect={setSelectedCategory}
                    fullWidth
                  />
                </section>
              )}

              {/* ── SECTION: Findings ─────────────────────────── */}
              {show("findings") && (
                <section className="dash-section" id="sec-findings">
                  <SectionAnchor
                    id="sec-findings"
                    label="Findings & Evidence"
                    badge={findingCount > 0 ? findingCount : null}
                  />
                  <FindingsPanel
                    health={health}
                    metrics={analysis.metrics}
                    findings={findings}
                    findingsLoading={findingsLoading}
                  />
                </section>
              )}

              {/* ── SECTION: Hotspots ─────────────────────────── */}
              {show("hotspots") && (
                <section className="dash-section" id="sec-hotspots">
                  <SectionAnchor
                    id="sec-hotspots"
                    label="Hotspots & Recommendations"
                    badge={hotspotCount > 0 ? hotspotCount : null}
                  />
                  <HotspotsSection
                    health={health}
                    metrics={analysis.metrics}
                  />
                </section>
              )}

              {/* ── SECTION: Recommendations ──────────────────── */}
              {show("recs") && (
                <section className="dash-section" id="sec-recs">
                  <SectionAnchor
                    id="sec-recs"
                    label="Recommendations"
                    badge={recommendCount > 0 ? recommendCount : null}
                  />
                  <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                    <div className="panel-header-row">
                      <div>
                        <h3 className="panel-title">Actionable Recommendations</h3>
                        <p style={{ color: "#64748b", fontSize: "13px", marginTop: "4px" }}>
                          Prioritized improvements based on detected repository risks.
                        </p>
                      </div>
                    </div>
                    {(health.recommendations ?? []).length === 0 ? (
                      <p className="empty-state">No recommendations generated for this analysis.</p>
                    ) : (
                      <ol style={{ display: "flex", flexDirection: "column", gap: "10px", margin: 0, paddingLeft: "0", listStyle: "none" }}>
                        {(health.recommendations ?? []).map((rec, idx) => {
                          const text = typeof rec === "string" ? rec : rec.title || rec.recommendation || rec.message || JSON.stringify(rec);
                          const cat = typeof rec === "object" && rec.category ? rec.category : null;
                          return (
                            <li
                              key={idx}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "12px",
                                padding: "12px 16px",
                                background: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: "10px",
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                <span className="hotspot-num" style={{ minWidth: "24px", height: "24px", borderRadius: "999px", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "12px", fontWeight: 700 }}>
                                  {idx + 1}
                                </span>
                                <span style={{ color: "#0f172a", fontSize: "14px", fontWeight: 500 }}>{text}</span>
                              </div>
                              {cat && (
                                <span style={{ fontSize: "11px", fontWeight: 600, color: "#4338ca", background: "#eef2ff", padding: "3px 8px", borderRadius: "6px" }}>
                                  {cat}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                </section>
              )}

              {/* ── SECTION: AI Summary ───────────────────────── */}
              {show("ai") && (
                <section className="dash-section" id="sec-ai">
                  <SectionAnchor id="sec-ai" label="AI Analysis Summary" />
                  <AiSummary
                    health={health}
                    metrics={analysis.metrics}
                  />
                </section>
              )}

              {/* ── SECTION: Repo Files ───────────────────────── */}
              {show("files") && (
                <section className="dash-section" id="sec-files">
                  <SectionAnchor
                    id="sec-files"
                    label="Repository Files"
                    badge={repoFiles.length > 0 ? repoFiles.length : null}
                  />
                  <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                    <div className="panel-header-row" style={{ gap: "12px", flexWrap: "wrap" }}>
                      <h3 className="panel-title">Repository Files</h3>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="Filter files (e.g. .py, src/)…"
                        value={fileFilter}
                        onChange={(e) => setFileFilter(e.target.value)}
                        style={{ maxWidth: "260px", padding: "6px 12px", fontSize: "13px" }}
                      />
                    </div>
                    {filesLoading ? (
                      <p className="empty-state">Loading repository files…</p>
                    ) : repoFiles.length === 0 ? (
                      <p className="empty-state">No files loaded (repository may be private or rate-limited).</p>
                    ) : (
                      <ul className="recent-list" style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "420px", overflowY: "auto" }}>
                        {repoFiles
                          .filter((f) => !fileFilter || f.path.toLowerCase().includes(fileFilter.toLowerCase()))
                          .slice(0, 100)
                          .map((f) => (
                            <li
                              key={f.path}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                padding: "8px 12px",
                                background: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: "8px",
                                fontSize: "13px",
                              }}
                            >
                              <span style={{ fontFamily: "monospace", color: "#0f172a" }}>{f.path}</span>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <button
                                  type="button"
                                  className="analyze-btn"
                                  onClick={() => handleOpenFile(f.path)}
                                  style={{ fontSize: "12px", padding: "4px 10px" }}
                                >
                                  Open
                                </button>
                                {repository?.repository_url && (
                                  <a
                                    href={`${repository.repository_url.replace(/\.git$/, "")}/blob/HEAD/${f.path}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{ color: "#4f46e5", fontSize: "12px", fontWeight: 600, textDecoration: "none" }}
                                  >
                                    GitHub ↗
                                  </a>
                                )}
                              </div>
                            </li>
                          ))}
                      </ul>
                    )}
                    {selectedFile && (
                      <div ref={fileViewerRef} style={{ marginTop: "8px", border: "1px solid #e2e8f0", borderRadius: "12px", overflow: "hidden", background: "#f8fafc" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: "#ffffff", borderBottom: "1px solid #e2e8f0" }}>
                          <span style={{ fontFamily: "monospace", fontWeight: 600, fontSize: "13px", color: "#0f172a" }}>{selectedFile}</span>
                          <button
                            type="button"
                            className="topbar-signout-btn"
                            onClick={() => setSelectedFile(null)}
                            style={{ fontSize: "12px", padding: "4px 10px" }}
                          >
                            Close
                          </button>
                        </div>
                        <pre style={{ margin: 0, padding: "14px", maxHeight: "420px", overflow: "auto", fontSize: "12.5px", lineHeight: 1.5, color: "#0f172a", fontFamily: "monospace", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                          {fileLoading ? "Loading file…" : fileContent}
                        </pre>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* ── Floating Repo Chat Widget ─────────────────── */}
              <div style={{ position: "fixed", bottom: "24px", right: "24px", zIndex: 100, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "12px" }}>
                {chatOpen && (
                  <div
                    className="panel"
                    style={{
                      width: "380px",
                      maxWidth: "calc(100vw - 32px)",
                      height: "480px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                      padding: "16px",
                      boxShadow: "0 16px 40px rgba(15, 23, 42, 0.16)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px" }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a" }}>💬 Repo Assistant</div>
                        <div style={{ fontSize: "11.5px", color: "#64748b" }}>Bedrock Guardrails • Repo-only Q&amp;A</div>
                      </div>
                      <button
                        type="button"
                        className="topbar-signout-btn"
                        onClick={() => setChatOpen(false)}
                        style={{ padding: "4px 8px", fontSize: "12px" }}
                      >
                        ✕
                      </button>
                    </div>

                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      {[
                        "Top security risks?",
                        "Fix first?",
                        "Improve score?",
                      ].map((q) => (
                        <button
                          key={q}
                          type="button"
                          className="topbar-signout-btn"
                          onClick={() => handleSendChat(q)}
                          disabled={chatLoading}
                          style={{ fontSize: "11px", padding: "4px 8px" }}
                        >
                          {q}
                        </button>
                      ))}
                    </div>

                    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "8px", overflowY: "auto", padding: "10px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px" }}>
                      {chatMessages.length === 0 ? (
                        <p className="empty-state" style={{ margin: 0, fontSize: "12.5px" }}>
                          Ask about {repository?.owner}/{repository?.repository_name}&apos;s security, findings, hotspots, or fixes.
                        </p>
                      ) : (
                        chatMessages.map((m, i) => (
                          <div
                            key={i}
                            style={{
                              alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                              maxWidth: "85%",
                              padding: "8px 12px",
                              borderRadius: "10px",
                              background: m.role === "user" ? "#4f46e5" : "#ffffff",
                              color: m.role === "user" ? "#ffffff" : "#0f172a",
                              border: m.role === "user" ? "none" : "1px solid #e2e8f0",
                              fontSize: "12.5px",
                              lineHeight: 1.45,
                              whiteSpace: "pre-wrap",
                            }}
                          >
                            {m.text}
                          </div>
                        ))
                      )}
                      <div ref={chatEndRef} />
                    </div>

                    <div style={{ display: "flex", gap: "8px" }}>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="Ask about this repo…"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && !chatLoading && handleSendChat()}
                        style={{ padding: "8px 10px", fontSize: "13px" }}
                      />
                      <button
                        type="button"
                        className="analyze-btn"
                        onClick={() => handleSendChat()}
                        disabled={chatLoading || !chatInput.trim()}
                        style={{ padding: "8px 14px", fontSize: "13px" }}
                      >
                        {chatLoading ? "…" : "Send"}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className="analyze-btn"
                  onClick={() => setChatOpen((v) => !v)}
                  style={{ borderRadius: "999px", padding: "12px 18px", fontSize: "14px", boxShadow: "0 8px 24px rgba(79, 70, 229, 0.35)" }}
                >
                  {chatOpen ? "✕ Close Chat" : "💬 Ask Repo AI"}
                </button>
              </div>
            </>
          )}

          {/* ── category drill-down overlay ── */}
          {isCompleted && health && selectedCategory && (
            <CategoryDetail
              categoryKey={selectedCategory}
              scores={health.scores}
              metrics={analysis.metrics}
              onClose={() => setSelectedCategory(null)}
            />
          )}

        </div>
          </>
        )}
      </div>
    </div>
  );
}
