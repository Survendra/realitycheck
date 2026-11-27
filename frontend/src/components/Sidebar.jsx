const NAV = [
  { id: "dashboard", icon: "⊞", label: "Dashboard" },
  { id: "repositories", icon: "⌥", label: "Repositories" },
  { id: "analyses", icon: "⟳", label: "Analyses" },
  { id: "pr", icon: "⇄", label: "PR Monitoring" },
  { id: "reports", icon: "▤", label: "Reports" },
  { id: "settings", icon: "⚙", label: "Settings" },
];

export default function Sidebar({ activeNav = "dashboard", onSelectNav }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">RC</div>
        <div>
          <div className="sidebar-logo-name">RealityCheck</div>
          <div className="sidebar-logo-sub">Health &amp; Risk Intelligence</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {NAV.map((item) => (
          <button
            key={item.id}
            className={`sidebar-nav-item${activeNav === item.id ? " active" : ""}`}
            onClick={() => onSelectNav?.(item.id)}
          >
            <span className="sidebar-nav-icon">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-github">
          <span className="github-dot connected" />
          <span>Connected</span>
        </div>
        <div className="sidebar-github-label">GitHub</div>
      </div>
    </aside>
  );
}
