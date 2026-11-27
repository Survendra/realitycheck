import { useState } from "react";

function userInitials(user) {
  if (!user) return "?";
  const name = user.name || user.given_name || user.email || "";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  if (parts[0]) return parts[0].slice(0, 2).toUpperCase();
  return "RC";
}

export default function Topbar({ repository, analysis, onAnalyze, analyzing, user, onSignOut, onResetRepo }) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen,  setMenuOpen]  = useState(false);
  const hasRepo    = !!repository;
  const repoLabel  = (() => {
    if (!repository) return "";
    if (repository.owner && repository.repository_name) {
      return `${repository.owner}/${repository.repository_name}`;
    }
    try {
      const parts = new URL(repository.repository_url).pathname.replace(/^\//, "").replace(/\.git$/, "").split("/");
      if (parts.length >= 2) return `${parts[0]}/${parts[1]}`;
    } catch { /* ignore */ }
    return repository.repository_url || "Repository";
  })();
  const isPublic   = repository?.private === false;
  const initials   = userInitials(user);
  const userEmail  = user?.email ?? "";

  const lastAnalysis = analysis?.completed_at
    ? new Date(analysis.completed_at).toLocaleString("en-US", {
        month: "short", day: "numeric", year: "numeric",
        hour: "numeric", minute: "2-digit",
      })
    : null;

  return (
    <div className="topbar">
      {/* Top strip: breadcrumb + right icons always in one flex row */}
      <div className="topbar-strip">
        <div className="topbar-breadcrumb">
          {hasRepo && onResetRepo ? (
            <button
              type="button"
              className="breadcrumb-muted"
              onClick={onResetRepo}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", font: "inherit" }}
            >
              Repositories
            </button>
          ) : (
            <span className="breadcrumb-muted">Repositories</span>
          )}
          {hasRepo && (
            <>
              <span className="breadcrumb-sep">›</span>
              <span className="breadcrumb-current">
                {repoLabel}
              </span>
            </>
          )}
        </div>

        <div className="topbar-actions" style={{ position: "relative" }}>
          <button
            className="topbar-icon-btn"
            aria-label="Notifications"
            onClick={() => { setNotifOpen((v) => !v); setMenuOpen(false); }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
          </button>

          {notifOpen && (
            <div style={{ position: "absolute", top: "42px", right: 0, width: "260px", background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px", boxShadow: "0 10px 30px rgba(15,23,42,0.1)", padding: "12px", zIndex: 50 }}>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#0f172a", marginBottom: "6px" }}>Notifications</div>
              {analysis?.status === "COMPLETED" ? (
                <div style={{ fontSize: "12.5px", color: "#334155", background: "#f8fafc", padding: "8px 10px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                  Analysis completed for <strong>{repoLabel}</strong> ({analysis.health?.overall_score ?? "—"}/100).
                </div>
              ) : (
                <div style={{ fontSize: "12.5px", color: "#64748b" }}>No new notifications.</div>
              )}
            </div>
          )}

          {/* user menu */}
          <div className="topbar-user-menu">
            <div
              className="topbar-avatar"
              title={userEmail}
              aria-label={`Signed in as ${userEmail}`}
            >
              {initials}
            </div>
            {onSignOut && (
              <button
                className="topbar-signout-btn"
                onClick={onSignOut}
                aria-label="Sign out"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                  <polyline points="16 17 21 12 16 7"/>
                  <line x1="21" y1="12" x2="9" y2="12"/>
                </svg>
                Sign out
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Repo header row */}
      {hasRepo && (
        <div className="repo-header">
          <div className="repo-header-left">
            <div className="repo-gh-icon">
              <svg height="20" viewBox="0 0 16 16" width="20" fill="currentColor">
                <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38
                  0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13
                  -.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66
                  .07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15
                  -.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0
                  1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82
                  1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01
                  1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
              </svg>
            </div>
            <div>
              <div className="repo-title-row">
                <h2 className="repo-title">
                  {repoLabel}
                </h2>
                {repository.private != null && (
                  <span className="repo-badge">
                    {isPublic ? "Public" : "Private"}
                  </span>
                )}
              </div>
              <div className="repo-desc">
                {repository.description || "Repository analysis dashboard"}
              </div>
            </div>
          </div>

          <div className="repo-header-right" style={{ position: "relative" }}>
            {lastAnalysis && (
              <span className="last-analysis-label">
                Last Analysis: {lastAnalysis} ↻
              </span>
            )}
            <button
              className="analyze-btn"
              onClick={onAnalyze}
              disabled={analyzing}
            >
              {analyzing ? (
                <><span className="btn-spinner" /> Analyzing…</>
              ) : (
                <>▶ Analyze Now</>
              )}
            </button>
            <button
              className="topbar-icon-btn"
              aria-label="More options"
              onClick={() => { setMenuOpen((v) => !v); setNotifOpen(false); }}
            >
              ⋯
            </button>
            {menuOpen && (
              <div style={{ position: "absolute", top: "44px", right: 0, width: "190px", background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px", boxShadow: "0 10px 30px rgba(15,23,42,0.1)", padding: "6px", zIndex: 50, display: "flex", flexDirection: "column", gap: "2px" }}>
                {repository?.repository_url && (
                  <a
                    href={repository.repository_url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ padding: "8px 10px", fontSize: "13px", color: "#0f172a", textDecoration: "none", borderRadius: "8px" }}
                    onClick={() => setMenuOpen(false)}
                  >
                    Open on GitHub ↗
                  </a>
                )}
                {onResetRepo && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onResetRepo(); }}
                    style={{ textAlign: "left", padding: "8px 10px", fontSize: "13px", color: "#0f172a", background: "none", border: "none", borderRadius: "8px", cursor: "pointer" }}
                  >
                    Switch Repository
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
