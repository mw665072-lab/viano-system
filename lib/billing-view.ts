import type { BillingStatusResponse, PlanInfo } from "./api";

// Existing individual-plan UI configuration. No unimplemented feature claims.
export const PLAN_PRESENTATION: Record<string, { popular?: boolean; features: string[] }> = {
  core: { features: [] }, pro: { popular: true, features: [] }, elite: { features: [] },
};
export const CUSTOM_CONTACT_HREF = "mailto:sales@viano.io?subject=Custom%20plan%20inquiry";
// The existing catalog is USD major units; preview line items provide currency and cents.
export function planMoney(amount: number, currency = "USD") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount);
}
export function billingDate(value?: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : null;
}
export function planStatus(b: BillingStatusResponse) {
  const status = b.status || b.subscription?.status;
  if (status === "past_due") return { tone: "red", text: "Past due" };
  if (b.subscription?.cancel_at_period_end) return { tone: "amber", text: billingDate(b.subscription.current_period_end) ? `Ends ${billingDate(b.subscription.current_period_end)}` : "Canceling" };
  // The API has no trial_end field. Never substitute current_period_end for it.
  if (status === "trialing") return { tone: "blue", text: "Trial" };
  if (status === "active") return { tone: "green", text: "Active" };
  return status && status !== "free" ? { tone: "gray", text: status.replaceAll("_", " ") } : null;
}
export function recommendedPlan(plans: PlanInfo[], currentPrice: number) {
  return plans.find(p => PLAN_PRESENTATION[p.slug]?.popular) ?? plans.find(p => p.monthly_price > currentPrice);
}
