/**
 * Shown before a repository is registered — simple URL input.
 */
export default function InputPage({ repositoryUrl, onChange, onSubmit, loading, error }) {
  return (
    <div className="input-page">
      <div className="input-page-inner">
        <div className="input-badge">SOFTWARE HEALTH INTELLIGENCE</div>
        <h1 className="input-heading">
          Understand the health<br />of your software.
        </h1>
        <p className="input-sub">
          Analyze architecture, complexity, security, testing,
          dependencies and repository activity.
        </p>

        <div className="input-form">
          <input
            type="text"
            className="input-field"
            placeholder="https://github.com/owner/repository"
            value={repositoryUrl}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !loading && onSubmit()}
          />
          <button className="input-submit" onClick={onSubmit} disabled={loading}>
            {loading ? "Analyzing…" : "Analyze Repository"}
          </button>
        </div>

        {error && <div className="input-error">{error}</div>}
      </div>
    </div>
  );
}
