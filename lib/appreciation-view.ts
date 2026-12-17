import type { PropertyOpportunityItem } from "./api";

export function formatGain(amount: number): string {
  if (!Number.isFinite(amount) || amount === 0) return "";
  const value = Math.abs(amount);
  return `${amount < 0 ? "−" : "+"}$${(value / (value >= 1_000_000 ? 1_000_000 : 1000)).toFixed(1)}${value >= 1_000_000 ? "M" : "K"}`;
}

export function purchaseDate(value: string | null | undefined, compact = false): string | null {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toLocaleDateString("en-US", { month: "short", ...(compact ? {} : { day: "numeric" }), year: "numeric", timeZone: "UTC" });
}

export function gainPercentage(value: number | null | undefined): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return `${value < 0 ? "−" : value > 0 ? "+" : ""}${Math.abs(value).toLocaleString("en-US", { maximumFractionDigits: 1 })}% since purchase`;
}

export function appreciationRows(properties: PropertyOpportunityItem[], sort: "gain" | "bought" = "gain", ascending = false) {
  return properties.filter(p => Number.isFinite(p.appreciation_amount) && p.appreciation_amount !== 0).sort((a, b) => {
    const av = sort === "gain" ? a.appreciation_amount : Date.parse(a.last_sale_date);
    const bv = sort === "gain" ? b.appreciation_amount : Date.parse(b.last_sale_date);
    if (!Number.isFinite(av)) return Number.isFinite(bv) ? 1 : a.property_id.localeCompare(b.property_id);
    if (!Number.isFinite(bv)) return -1;
    return (ascending ? av - bv : bv - av) || a.property_id.localeCompare(b.property_id);
  });
}
