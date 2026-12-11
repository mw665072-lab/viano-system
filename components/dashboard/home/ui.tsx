"use client"

import Link from "next/link"
import type { ComponentProps, ReactNode } from "react"
import { AlertTriangle } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import type { Tone } from "@/lib/dashboard-view"

/** Shared pieces of the dashboard. Every colour is a theme token (app/globals.css), so dark mode follows. */

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"

export function DashCard({ className = "", children, ...rest }: ComponentProps<"section">) {
  return (
    <section {...rest} className={`min-w-0 rounded-[24px] border border-surface-border bg-surface p-6 text-ink ${className}`}>
      {children}
    </section>
  )
}

/** 12px / 700 / uppercase / .08em: the small label above a card's title. */
export function SectionLabel({ children, className = "text-ink-muted", as: Tag = "p", id }: { children: ReactNode; className?: string; as?: "p" | "h2"; id?: string }) {
  return (
    <Tag id={id} className={`text-[12px] font-bold uppercase leading-4 tracking-[0.08em] ${className}`}>
      {children}
    </Tag>
  )
}

const TONES: Record<Tone, string> = {
  red: "bg-chip-red text-chip-red-ink",
  amber: "bg-chip-amber text-chip-amber-ink",
  green: "bg-chip-green text-chip-green-ink",
  gray: "bg-chip-gray text-chip-gray-ink",
  blue: "bg-chip-blue text-chip-blue-ink",
}

/** A 24px pill. Its text always states what the colour means. */
export function Chip({ tone, children, className = "" }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex h-6 max-w-full flex-none items-center whitespace-nowrap rounded-full px-2.5 text-[12px] font-bold leading-none ${TONES[tone]} ${className}`}>
      <span className="truncate">{children}</span>
    </span>
  )
}

const BUTTON_BASE = `inline-flex flex-none items-center justify-center gap-2 whitespace-nowrap rounded-[12px] px-4 text-sm font-bold transition-colors ${FOCUS_RING}`
export const BUTTON_PRIMARY = `${BUTTON_BASE} border border-primary bg-primary text-white hover:border-primary-strong hover:bg-primary-strong`
export const BUTTON_SECONDARY = `${BUTTON_BASE} border border-control-border bg-control text-ink hover:bg-control-hover`

export function ButtonLink({ variant = "secondary", className = "h-10", ...rest }: ComponentProps<typeof Link> & { variant?: "primary" | "secondary" }) {
  return <Link {...rest} className={`${variant === "primary" ? BUTTON_PRIMARY : BUTTON_SECONDARY} ${className}`} />
}

/** "View all" in a card header. */
export function ViewAllLink({ href, label = "View all", describedBy }: { href: string; label?: string; describedBy?: string }) {
  return (
    <Link
      href={href}
      aria-describedby={describedBy}
      className={`inline-flex min-h-8 flex-none items-center gap-1 rounded-md text-sm font-bold text-primary-strong hover:underline underline-offset-2 ${FOCUS_RING}`}
    >
      {label}
      <span aria-hidden="true">›</span>
    </Link>
  )
}

export function ProgressBar({ value, max, className = "h-2", label }: { value: number; max: number; className?: string; label: string }) {
  const percent = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      className={`w-full overflow-hidden rounded-full bg-track ${className}`}
    >
      <div className="h-full rounded-full bg-success transition-[width] duration-500" style={{ width: `${percent}%` }} />
    </div>
  )
}

/** Month over day. The month turns red when the date has passed; the label says so too. */
export function DateBlock({ month, day, overdue, label, size = "lg" }: { month: string; day: number; overdue: boolean; label: string; size?: "lg" | "sm" }) {
  const large = size === "lg"
  return (
    <span
      role="img"
      aria-label={label}
      className={`flex flex-none flex-col items-center justify-center text-center ${large ? "w-[52px]" : "w-10"}`}
    >
      <span aria-hidden="true" className={`font-extrabold uppercase leading-none ${large ? "text-[11px]" : "text-[10px]"} ${overdue ? "text-danger-ink" : "text-ink-muted"}`}>
        {month}
      </span>
      <span aria-hidden="true" className={`mt-1 font-extrabold leading-none text-ink ${large ? "text-[22px]" : "text-[20px]"}`}>
        {day}
      </span>
    </span>
  )
}

/** A failed card: says so and retries, inside the card. */
export function CardError({ onRetry, className = "" }: { onRetry: () => void; className?: string }) {
  return (
    <div role="alert" className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-chip-red px-4 py-3 text-sm text-chip-red-ink ${className}`}>
      <AlertTriangle className="h-4 w-4 flex-none" aria-hidden="true" />
      <span className="font-semibold">Couldn&apos;t load this.</span>
      <button type="button" onClick={onRetry} className={`min-h-8 rounded-md font-bold underline underline-offset-2 ${FOCUS_RING}`}>
        Retry
      </button>
    </div>
  )
}

/** Visually hidden "Loading …" for screen readers, next to a skeleton. */
export function LoadingLabel({ children }: { children: ReactNode }) {
  return <span role="status" className="sr-only">Loading {children}</span>
}

export { Skeleton }

/** A tinted 32px icon square for a card header. */
export function IconSquare({ tone, children }: { tone: "red" | "green"; children: ReactNode }) {
  return (
    <span aria-hidden="true" className={`flex h-8 w-8 flex-none items-center justify-center rounded-[10px] ${tone === "red" ? "bg-chip-red text-chip-red-ink" : "bg-chip-green text-chip-green-ink"}`}>
      {children}
    </span>
  )
}

/** A gray count chip next to a title, with words for screen readers. */
export function CountChip({ count, noun }: { count: number; noun: string }) {
  return (
    <Chip tone="gray">
      {count}
      <span className="sr-only"> {noun}</span>
    </Chip>
  )
}
