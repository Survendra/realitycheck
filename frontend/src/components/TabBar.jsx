const TABS = [
  { id: "overview",    label: "Overview",           icon: "◎" },
  { id: "categories",  label: "Health Categories",  icon: "⬡" },
  { id: "findings",    label: "Findings",            icon: "⚑" },
  { id: "hotspots",    label: "Hotspots",            icon: "🔥" },
  { id: "recs",        label: "Recommendations",     icon: "💡" },
  { id: "ai",          label: "AI Summary",          icon: "✦" },
  { id: "files",       label: "Repo Files",          icon: "📁" },
];

export default function TabBar({ active = "overview", onChange, disabled = false }) {
  return (
    <div className="tab-bar" role="tablist" aria-label="Dashboard sections">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={active === tab.id}
          className={`tab-btn${active === tab.id ? " active" : ""}${disabled ? " tab-btn--disabled" : ""}`}
          onClick={() => !disabled && onChange?.(tab.id)}
          disabled={disabled}
        >
          <span className="tab-btn-icon" aria-hidden="true">{tab.icon}</span>
          <span className="tab-btn-label">{tab.label}</span>
        </button>
      ))}
    </div>
  );
}
