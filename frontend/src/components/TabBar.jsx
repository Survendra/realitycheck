const TABS = ["Overview", "Findings", "History", "PR Impact", "Settings"];

export default function TabBar({ active = "Overview", onChange }) {
  return (
    <div className="tab-bar">
      {TABS.map((tab) => (
        <button
          key={tab}
          className={`tab-btn${active === tab ? " active" : ""}`}
          onClick={() => onChange?.(tab)}
        >
          {tab}
        </button>
      ))}
    </div>
  );
}
