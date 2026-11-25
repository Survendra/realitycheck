const NAV = [
  { icon: "⊞", label: "Dashboard", active: true },
  { icon: "⌥", label: "Repositories" },
  { icon: "⟳", label: "Analyses" },
  { icon: "⌥", label: "PR Monitoring" },
  { icon: "▤", label: "Reports" },
  { icon: "⚙", label: "Settings" },
];

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">RC</div>
        <div>
          <div className="sidebar-logo-name">RealityCheck</div>
          <div className="sidebar-logo-sub">Software Health &amp; Risk Intelligence</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {NAV.map((item) => (
          <button
            key={item.label}
            className={`sidebar-nav-item${item.active ? " active" : ""}`}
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
