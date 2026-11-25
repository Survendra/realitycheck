export default function Topbar({ repository, analysis, onAnalyze, analyzing }) {
  const hasRepo = !!repository;
  const isPublic = repository?.private === false;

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
          <span className="breadcrumb-muted">Repositories</span>
          {hasRepo && (
            <>
              <span className="breadcrumb-sep">›</span>
              <span className="breadcrumb-current">
                {repository.owner}/{repository.repository_name}
              </span>
            </>
          )}
        </div>

        <div className="topbar-actions">
          <button className="topbar-icon-btn" aria-label="Notifications">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
          </button>
          <button className="topbar-icon-btn" aria-label="Help">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
          </button>
          <div className="topbar-avatar">JD</div>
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
                  {repository.owner}/{repository.repository_name}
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

          <div className="repo-header-right">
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
                <>
                  <span className="btn-spinner" /> Analyzing…
                </>
              ) : (
                <>▶ Analyze Now</>
              )}
            </button>
            <button className="topbar-icon-btn" aria-label="More options">⋯</button>
          </div>
        </div>
      )}
    </div>
  );
}
