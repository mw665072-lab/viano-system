import type { FlaggedSystem } from "./api";
import { daysBetween, type Chip } from "./dashboard-view";
import { formatDay } from "./outreach-dates";
export interface ClientProperty {
  id: string;
  name: string;
  location: string;
  clientName?: string;
  city?: string;
  state?: string;
  createdAt?: string;
  detailedStatus: string;
  isDraft?: boolean;
  isTransferred?: boolean;
  brokerageStatus?: 'stored' | 'broker_hold';
}
export const setupStatuses = new Set(["pending", "draft", "started", "downloading", "generating_messages", "storing_messages", "in_progress", "processing", "paused", "insufficient_credits"]);
export const shortDate = (date: string) => formatDay(date.slice(0, 10), { month: "short", day: "numeric" });
export const initials = (name: string) => name.trim().split(/\s+/).filter(Boolean).map(w => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join("").toUpperCase();
export const overdueCount = (systems: FlaggedSystem[]) => systems.filter(s => s.percentage_used >= 100 || /overdue/i.test(s.timeframe)).length;
export function clientStatus(p: ClientProperty, overdue: number | null, next: string | undefined, gain: number | undefined, today: string): Chip & {
  fallback?: boolean;
} {
  if (p.brokerageStatus === "stored")
    return { tone: "gray", label: "Stored" };
  if (p.brokerageStatus === "broker_hold")
    return { tone: "amber", label: "Pending change" };
  if (overdue === null)
    return { tone: "red", label: "Needs attention" };
  if (overdue > 0)
    return { tone: "red", label: `${overdue} systems` };
  if (p.isDraft || setupStatuses.has(p.detailedStatus))
    return { tone: "gray", label: "Setting up" };
  if (next && daysBetween(today, next.slice(0, 10)) >= 0 && daysBetween(today, next.slice(0, 10)) <= 30)
    return { tone: "amber", label: shortDate(next) };
  if (gain != null && gain > 0)
    return { tone: "green", label: `+${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(gain)}` };
  return { tone: "green", label: "All good", fallback: true };
}
export const clientAddress = (p: ClientProperty) => [p.name, [p.city, p.state].filter(Boolean).join(", ") || p.location].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(" · ");

const LIST_KEYS = ["q", "filter", "status", "state", "sort", "page"];
/** The client list's search, filters and page, kept while a property is opened and edited. */
export function listQuery(params: { get(name: string): string | null }): string {
  const query = new URLSearchParams();
  for (const key of LIST_KEYS) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  return query.toString();
}
const withQuery = (path: string, query: string) => query ? `${path}?${query}` : path;
/** `twoSided`: selected beside the client list; otherwise the property's own page. */
export function propertyHref(id: string, list = "", twoSided = false): string {
  if (!twoSided) return withQuery(`/manage-properties/${encodeURIComponent(id)}`, list);
  const query = new URLSearchParams(list);
  query.set("id", id);
  return withQuery("/manage-properties", query.toString());
}
export const editPropertyHref = (id: string, list = "") => withQuery(`/manage-properties/${encodeURIComponent(id)}/edit`, list);
