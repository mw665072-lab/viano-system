import type { SystemResponse } from "./api";
import { formatSystemType } from "./system-status";
export type SystemSummary = Partial<SystemResponse>;
export type SystemTone = "red" | "amber" | "green" | "gray";
export const systemLabels = { red: "Past typical life", amber: "Nearing end", green: "OK", gray: "Year unknown" };
export function systemName(s: SystemSummary) {
  const type = s.system_type ? formatSystemType(s.system_type) : "System";
  const name = s.name?.trim().replace(/\s*·\s*/g, " ");
  return name ? name.toLowerCase().includes(type.toLowerCase()) ? name : `${type} ${name}` : type;
}
export function installedYear(s: SystemSummary) {
  return s.replacement_history?.filter(e => !e.undone_at && e.event_type === "full_replacement").sort((a,b) => b.replacement_date.localeCompare(a.replacement_date))[0]?.replacement_date.slice(0,4) ?? null;
}
export function getSystemTone(s: SystemSummary): SystemTone {
  if (s.lifecycle_status === "critical") return "red";
  if (s.lifecycle_status === "budgeting") return "amber";
  if (s.lifecycle_status === "within_lifespan") return "green";
  if (s.age_unknown || ["unknown", "remaining_life_unknown", "no_lifespan_rule"].includes(s.lifecycle_status ?? "")) return "gray";
  if (s.alert_tier === "Tier 2") return "red";
  if (s.alert_tier === "Tier 1") return "amber";
  if (s.current_age == null || !installedYear(s) || !s.lifespan_max) return "gray";
  if (s.current_age >= s.lifespan_max) return "red";
  return s.current_age >= .75 * s.lifespan_max ? "amber" : "green";
}
function hasQualitativeReview(s: SystemSummary) {
  return (s.review_flags ?? []).some(flag => /Inspector wrote ["\u201c]nearing the end of its typical life expectancy["\u201d]/i.test(flag.message));
}
/** Only documented per-system inspector text and known review cases become notes. */
export function systemNotes(s: SystemSummary) {
  if (s.inspection_superseded) return [];
  const raw = s.inspector_remaining_life_qualitative?.trim() || s.inspector_remaining_life_text?.trim() || (hasQualitativeReview(s) ? "Nearing the end of its typical life expectancy." : null);
  // Only inspector comments belong in notes, never diagnostic explanations.
  const safe = raw && !/invented|without a number|no number given|extraction|pipeline/i.test(raw) ? raw : null;
  const text = safe ? safe.charAt(0).toUpperCase() + safe.slice(1).replace(/[.!?]?$/, match => match || ".") : s.inspector_remaining_life_years != null ? `Inspector estimated ${s.inspector_remaining_life_years} years remaining.` : null;
  return text ? [{ text, source: s.remaining_life_source === "inspection_report" ? "Home inspection" : null, date: s.inspector_remaining_life_as_of }] : [];
}
export function needsConditionConfirmation(s: SystemSummary) {
  return !s.inspection_superseded && (hasQualitativeReview(s) || s.inspector_estimate_ignored_reason === "qualitative_only" || (s.review_flags ?? []).some(flag => ["needs_confirmation", "unconfirmed_condition", "qualitative_remaining_life"].includes(flag.code)));
}
export function systemMetadata(s: SystemSummary) {
  const year = installedYear(s);
  return [s.brand?.trim(), year ? `Installed ${year}` : s.current_age == null ? "Install year not found in the report \u00b7 add it to time alerts" : null,
    s.current_age != null ? `${Math.round(s.current_age * 10) / 10} yrs old` : null,
    s.lifespan_max && s.lifespan_max > 0 ? `typical life ${s.lifespan_min == null || s.lifespan_min === s.lifespan_max ? s.lifespan_max : `${s.lifespan_min}\u2013${s.lifespan_max}`} yrs` : null].filter(Boolean).join(" \u00b7 ");
}

export function sortedSystems<T extends SystemSummary>(systems: T[]): T[] {
  const rank = { red: 0, amber: 1, green: 2, gray: 3 };
  const unknownAge = (system: SystemSummary) => system.age_unknown || system.current_age == null;
  return [...systems].sort((a,b) => Number(unknownAge(a)) - Number(unknownAge(b)) || rank[getSystemTone(a)] - rank[getSystemTone(b)] || (b.current_age ?? -1) - (a.current_age ?? -1));
}
