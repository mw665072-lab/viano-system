import React from "react"
import { CalendarClock, CheckCircle2, Loader2, MinusCircle, PauseCircle, ShieldAlert, XCircle, type LucideIcon } from "lucide-react"
import type { OutreachVerification, PermitCheckStatus } from "@/lib/api"
import { PERMIT_CHECK_COPY, permitCheckStatus, type PermitCheckCopy, type PermitCheckSource } from "@/lib/permit-check"

const BASE = "inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap"

/** "Overdue", or "3 overdue" when given a count. Pending from an earlier month. */
export function OverdueBadge({ count }: { count?: number }) {
  return (
    <span className={`${BASE} bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/30`}>
      {count != null ? `${count} overdue` : "Overdue"}
    </span>
  )
}

/** "New", or "2 new" when given a count. Added after this month's text was sent. */
export function NewBadge({ count }: { count?: number }) {
  return (
    <span className={`${BASE} bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30`}>
      {count != null ? `${count} new` : "New"}
    </span>
  )
}

/** Overdue and New flags for one update. Renders nothing when neither applies. */
export function StatusBadges({ overdue, isNew }: { overdue?: boolean; isNew?: boolean }) {
  if (!overdue && !isNew) return null
  return (
    <>
      {overdue && <OverdueBadge />}
      {isNew && <NewBadge />}
    </>
  )
}

/** Overdue and New counts for a property or month. Renders nothing when both are 0. */
export function StatusCountBadges({ overdue, isNew }: { overdue: number; isNew: number }) {
  if (overdue <= 0 && isNew <= 0) return null
  return (
    <>
      {overdue > 0 && <OverdueBadge count={overdue} />}
      {isNew > 0 && <NewBadge count={isNew} />}
    </>
  )
}

const TONES: Record<PermitCheckCopy["tone"], string> = {
  progress: "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30",
  neutral: "bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10",
  success: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30",
  warning: "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30",
  danger: "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/30",
  hold: "bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-500/30",
}

const ICONS: Record<PermitCheckStatus, LucideIcon> = {
  pending: Loader2,
  scheduled: CalendarClock,
  verified: CheckCircle2,
  not_applicable: MinusCircle,
  unavailable: ShieldAlert,
  failed: XCircle,
  awaiting_review: PauseCircle,
}

/** A permit check status as a chip. The description is the tooltip and is read out with the label. */
export function PermitCheckChip({ status, title }: { status: PermitCheckStatus; title?: string }) {
  const copy = PERMIT_CHECK_COPY[status]
  const Icon = ICONS[status]
  const description = title || copy.description
  return (
    // `relative` keeps the sr-only text (absolutely positioned) anchored to the chip; without it the
    // text escapes the list's scroll container and makes the whole window scroll.
    <span className={`relative ${BASE} ${TONES[copy.tone]}`} title={description}>
      <Icon className={`w-3 h-3 flex-shrink-0${status === "pending" ? " animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
      {copy.label}
      <span className="sr-only">: {description}</span>
    </span>
  )
}

// Older backends send no check_status: chips keyed on `basis` (nothing for "based on the inspection").
const LEGACY_CHIPS: Partial<Record<OutreachVerification["basis"], PermitCheckStatus>> = {
  verified: "verified",
  not_yet_verified: "scheduled",
  unverified: "unavailable",
  on_hold: "awaiting_review",
}

/**
 * The permit check of an update that states a system age: a list item, or a card (whose prepared
 * draft also records the status it was prepared with). The same chip in the Messages list, the
 * property queue and the message dialog. Renders nothing for updates without a permit check.
 */
export function VerificationChip({ source }: { source: PermitCheckSource & { verification?: OutreachVerification | null } }) {
  const status = permitCheckStatus(source) ?? (source.verification ? LEGACY_CHIPS[source.verification.basis] : undefined)
  if (!status) return null
  return <PermitCheckChip status={status} />
}

/** "Contacted on Dec 15". */
export function ContactedChip({ label }: { label: string }) {
  return (
    <span className={`${BASE} bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30`}>
      <CheckCircle2 className="w-3 h-3 flex-shrink-0" aria-hidden="true" />
      {label}
    </span>
  )
}
