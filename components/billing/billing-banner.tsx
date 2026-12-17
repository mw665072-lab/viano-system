"use client"
import { AlertTriangle } from "lucide-react";
import type { BillingStatusResponse } from "@/lib/api";
import { messagesPausedNotice } from "@/lib/property-quota";
import "./billing.css";

export function BillingBanner({ billing, busy, onPayment, onSubscribe }: { billing?: BillingStatusResponse; busy: boolean; onPayment: () => void; onSubscribe?: () => void }) {
  const paused = messagesPausedNotice(billing);
  const pastDue = (billing?.status || billing?.subscription?.status) === "past_due";
  if (!paused && !pastDue) return null;
  const count = paused?.count;
  const subscribe = paused?.action === "subscribe" && onSubscribe;
  return <div className="billing-banner" role="alert"><AlertTriangle size={22} aria-hidden /><p>{count != null && count > 0 ? <>{count} scheduled {count === 1 ? "message is" : "messages are"} paused because of your billing status. They&apos;ll resume automatically once billing is fixed.</> : <>Your account is past due. Update your payment method to resolve your billing status.</>}</p><button className="billing-button billing-primary" disabled={busy} onClick={subscribe || onPayment}>{busy ? "Opening billing…" : subscribe ? "Choose a plan" : "Update payment"}</button></div>;
}
