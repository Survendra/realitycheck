/**
 * findingsUtils.js
 *
 * Pure data-transformation helpers for the Findings panel.
 * No JSX — keeps presentation fully separate from logic.
 */

/** Canonical severity order for sorting (lower index = higher priority). */
export const SEVERITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"];

/** Colour tokens keyed by severity string (upper-case). */
export const SEVERITY_META = {
  CRITICAL: { color: "#ef4444", bg: "#ef444415", label: "Critical" },
  HIGH:     { color: "#f97316", bg: "#f9731615", label: "High" },
  MEDIUM:   { color: "#f59e0b", bg: "#f59e0b15", label: "Medium" },
  LOW:      { color: "#22c55e", bg: "#22c55e15", label: "Low" },
  INFO:     { color: "#60a5fa", bg: "#60a5fa15", label: "Info" },
};

export function getSeverityMeta(sev) {
  return SEVERITY_META[(sev || "").toUpperCase()] ?? SEVERITY_META.INFO;
}

/** Sort findings: severity order first, then category alpha. */
export function sortFindings(findings) {
  return [...findings].sort((a, b) => {
    const ai = SEVERITY_ORDER.indexOf((a.severity || "INFO").toUpperCase());
    const bi = SEVERITY_ORDER.indexOf((b.severity || "INFO").toUpperCase());
    if (ai !== bi) return ai - bi;
    return (a.category || "").localeCompare(b.category || "");
  });
}

/** Collect unique categories from a findings array, sorted alpha. */
export function collectCategories(findings) {
  const cats = new Set(findings.map((f) => f.category).filter(Boolean));
  return ["All", ...Array.from(cats).sort()];
}

/**
 * Build metric evidence pills from an individual finding's data.
 * Returns an array of { label, value } pairs to display below the description.
 */
export function buildEvidencePills(finding) {
  const pills = [];
  if (finding.file)   pills.push({ label: "File",       value: finding.file });
  if (finding.line)   pills.push({ label: "Line",       value: String(finding.line) });
  if (finding.function) pills.push({ label: "Function", value: finding.function });
  if (finding.metric != null) pills.push({ label: "Metric", value: String(finding.metric) });
  return pills;
}

/**
 * Map a hotspot object (from health.hotspots) into the same shape
 * as a findings-table row so both can be rendered by one component.
 *
 * health.hotspots items: { category, severity, reason }
 */
export function normaliseHotspot(hotspot, index) {
  return {
    finding_id:  `hotspot-${index}`,
    category:    hotspot.category  ?? "General",
    severity:    hotspot.severity  ?? "MEDIUM",
    title:       hotspot.reason    ?? "Hotspot detected",
    description: hotspot.reason    ?? "",
    // no file/line/metric from hotspots
    _source: "hotspot",
  };
}

/**
 * Derive synthetic metric-evidence findings from analysis.metrics
 * for categories that store arrays (complexity hotspots, coupled modules).
 * These supplement the DynamoDB findings for richer evidence.
 */
export function buildMetricFindings(metrics) {
  if (!metrics) return [];
  const out = [];

  // ── Code Complexity hotspots ──────────────────────────────────────────────
  const complexityHotspots = metrics.complexity_hotspots ?? [];
  complexityHotspots.forEach((item, i) => {
    const c = Number(item.complexity ?? 0);
    out.push({
      finding_id:   `metric-complexity-${i}`,
      category:     "Code Complexity",
      severity:     c >= 30 ? "CRITICAL" : c >= 20 ? "HIGH" : "MEDIUM",
      title:        `High-complexity function: ${item.function ?? "unknown"}`,
      description:  `Cyclomatic complexity ${c}, nesting depth ${item.nesting_depth ?? 0}. High complexity increases maintenance cost and defect probability.`,
      file:         item.path,
      line:         item.line,
      function:     item.function,
      metric:       c,
      _source:      "metric",
    });
  });

  // ── Architecture – highly coupled modules ─────────────────────────────────
  const coupledModules = metrics.highly_coupled_modules ?? [];
  coupledModules.forEach((item, i) => {
    out.push({
      finding_id:   `metric-coupling-${i}`,
      category:     "Architecture",
      severity:     "MEDIUM",
      title:        `Highly coupled module: ${item.module ?? "unknown"}`,
      description:  `This module has ${item.dependency_count ?? 0} internal dependencies. High coupling makes refactoring and testing significantly harder.`,
      metric:       item.dependency_count,
      _source:      "metric",
    });
  });

  // ── Architecture – circular dependencies ─────────────────────────────────
  const cycles = metrics.circular_dependencies ?? [];
  cycles.forEach((cycle, i) => {
    out.push({
      finding_id:   `metric-cycle-${i}`,
      category:     "Architecture",
      severity:     "HIGH",
      title:        "Circular dependency detected",
      description:  `Import cycle: ${cycle}. Circular dependencies prevent clean module isolation and can cause import errors.`,
      _source:      "metric",
    });
  });

  return out;
}

/**
 * Merge DynamoDB findings + metric-derived findings, deduplicating
 * by a best-effort key (category + title + file).
 */
export function mergeFindings(dbFindings, metricFindings) {
  const seen = new Set(
    dbFindings.map((f) => `${f.category}|${f.title}|${f.file ?? ""}`)
  );
  const novel = metricFindings.filter(
    (f) => !seen.has(`${f.category}|${f.title}|${f.file ?? ""}`)
  );
  return [...dbFindings, ...novel];
}

/**
 * Derive recommendation→category mapping.
 * Returns [{ text, category }].
 */
const REC_CATEGORY_MAP = [
  ["complexity",           "Code Complexity"],
  ["test",                 "Test Coverage"],
  ["circular depend",      "Architecture"],
  ["coupled",              "Architecture"],
  ["documentation",        "Documentation"],
  ["maintenance activity", "Git Activity"],
  ["contributor",          "Git Activity"],
  ["security",             "Security"],
  ["dependency",           "Dependency Risk"],
  ["ownership",            "Git Activity"],
];

export function categoriseRecommendation(text) {
  const lower = (text || "").toLowerCase();
  for (const [keyword, cat] of REC_CATEGORY_MAP) {
    if (lower.includes(keyword)) return cat;
  }
  return null;
}
