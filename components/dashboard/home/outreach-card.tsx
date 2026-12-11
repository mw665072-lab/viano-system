"use client"

import Link from "next/link"
import { useState } from "react"
import { ChevronRight } from "lucide-react"
import { firstName, shortDueLabel, type WeekMessage } from "@/lib/dashboard-view"
import {
  BUTTON_PRIMARY,
  ButtonLink,
  CardError,
  Chip,
  DashCard,
  DateBlock,
  FOCUS_RING,
  LoadingLabel,
  ProgressBar,
  SectionLabel,
  Skeleton,
} from "./ui"
import { messageHref, useWeekOutreach } from "./use-week-outreach"

/** Rows shown before "Show all": a long overdue backlog shouldn't push the rest of the page away. */
const DESKTOP_ROWS = 8
const MOBILE_ROWS = 5

function titleText(toSend: number, overdue: number, short = false): string {
  const count = short ? `${toSend} to send` : `${toSend} ${toSend === 1 ? "message" : "messages"} to send`
  return overdue > 0 ? `${count} · ${overdue} overdue` : count
}

function ShowAllButton({ total, onClick, className = "" }: { total: number; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={`min-h-11 text-sm font-bold text-primary-strong hover:underline underline-offset-2 ${FOCUS_RING} ${className}`}>
      Show all {total} messages
    </button>
  )
}

// ---------------------------------------------------------------- desktop

function DesktopRow({ message, highlight }: { message: WeekMessage; highlight: boolean }) {
  return (
    <li className={`flex items-center gap-4 px-4 py-4 ${highlight ? "bg-primary-tint" : ""}`}>
      <DateBlock month={message.monthShort} day={message.dayOfMonth} overdue={message.overdue} label={message.dateLabel} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 max-w-full truncate text-[15px] font-extrabold leading-5 text-ink">{message.client}</p>
          <Chip tone={message.due.tone}>{message.due.label}</Chip>
          <Chip tone={message.type.tone}>{message.type.label}</Chip>
        </div>
        {message.reason && <p className="mt-1.5 truncate text-[14px] leading-5 text-ink-body" title={message.reason}>{message.reason}</p>}
        <p className="mt-0.5 truncate text-[12px] leading-4 text-ink-muted" title={message.address}>{message.address}</p>
      </div>
      <ButtonLink href={messageHref(message)} variant={highlight ? "primary" : "secondary"}>
        Open message<span className="sr-only"> for {message.client}</span>
      </ButtonLink>
    </li>
  )
}

function DesktopSkeleton() {
  return (
    <div aria-busy="true">
      <LoadingLabel>this week&apos;s outreach</LoadingLabel>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-7 w-72 max-w-full" />
        </div>
        <Skeleton className="h-10 w-64 rounded-[12px]" />
      </div>
      <div className="mt-5 divide-y divide-surface-border rounded-2xl border border-surface-border">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 px-4 py-4">
            <Skeleton className="h-12 w-[52px] rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-10 w-32 rounded-[12px]" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function OutreachCard({ className = "" }: { className?: string }) {
  const week = useWeekOutreach()
  const [showAll, setShowAll] = useState(false)
  const toSend = week.messages.length
  const firstOverdueId = week.messages.find(message => message.overdue)?.id
  const rows = showAll ? week.messages : week.messages.slice(0, DESKTOP_ROWS)

  return (
    <DashCard aria-labelledby="outreach-title" className={className}>
      {week.isLoading ? (
        <DesktopSkeleton />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <SectionLabel className="text-primary-strong">Your outreach this week</SectionLabel>
              <h2 id="outreach-title" className="mt-1.5 text-[22px] font-extrabold leading-7 text-ink">
                {week.failed ? "Your outreach this week" : titleText(toSend, week.overdue)}
              </h2>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-4">
              {!week.failed && week.sent !== null && week.sent + toSend > 0 && (
                <div className="w-[140px]">
                  <p className="flex items-baseline justify-between text-[12px] font-bold leading-4 text-ink-muted">
                    <span>Sent</span>
                    <span>{week.sent} of {week.sent + toSend}</span>
                  </p>
                  <ProgressBar value={week.sent} max={week.sent + toSend} className="mt-1.5 h-1.5" label="Messages sent this week" />
                </div>
              )}
              <ButtonLink href="/messages">Open Messages</ButtonLink>
            </div>
          </div>

          {week.failed ? (
            <CardError onRetry={week.retry} className="mt-5" />
          ) : toSend === 0 ? (
            <div className="mt-5 rounded-2xl border border-surface-border px-4 py-6 text-center">
              <p className="text-[15px] font-bold text-ink">You&apos;re all caught up this week.</p>
              <Link href="/messages" className={`mt-1 inline-flex min-h-8 items-center rounded-md text-sm font-bold text-primary-strong underline underline-offset-2 ${FOCUS_RING}`}>
                See everything in Messages
              </Link>
            </div>
          ) : (
            <>
              <ul aria-label="Messages to send this week" className="mt-5 divide-y divide-surface-border overflow-hidden rounded-2xl border border-surface-border">
                {rows.map(message => (
                  <DesktopRow key={message.id} message={message} highlight={message.id === firstOverdueId} />
                ))}
              </ul>
              {!showAll && toSend > DESKTOP_ROWS && <ShowAllButton total={toSend} onClick={() => setShowAll(true)} className="mt-2" />}
            </>
          )}
        </>
      )}
    </DashCard>
  )
}

// ---------------------------------------------------------------- phone

function MobileRow({ message }: { message: WeekMessage }) {
  return (
    <li className="border-t border-surface-border">
      <Link
        href={messageHref(message)}
        className={`flex min-h-11 items-center gap-3 px-4 py-[14px] hover:bg-control-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary`}
      >
        <DateBlock size="sm" month={message.monthShort} day={message.dayOfMonth} overdue={message.overdue} label={message.dateLabel} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 truncate text-[15px] font-extrabold leading-5 text-ink">{message.client}</span>
            <Chip tone={message.due.tone}>{shortDueLabel(message)}</Chip>
          </span>
          {message.reason && <span className="mt-1 block truncate text-[13px] leading-[18px] text-ink-body">{message.reason}</span>}
        </span>
        <ChevronRight className="h-5 w-5 flex-none text-ink-muted" aria-hidden="true" />
      </Link>
    </li>
  )
}

export function OutreachCardMobile() {
  const week = useWeekOutreach()
  const [showAll, setShowAll] = useState(false)
  const toSend = week.messages.length
  const rows = showAll ? week.messages : week.messages.slice(0, MOBILE_ROWS)
  // Sorted oldest first, so the first row is the oldest overdue message, or else the next one due.
  const first = week.messages[0]

  return (
    <section aria-labelledby="outreach-title-mobile" className="overflow-hidden rounded-[20px] border border-surface-border bg-surface text-ink">
      {week.isLoading ? (
        <div aria-busy="true" className="p-4">
          <LoadingLabel>this week&apos;s outreach</LoadingLabel>
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="mt-2 h-6 w-48" />
          <Skeleton className="mt-3 h-2 w-full" />
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="mt-4 flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="p-4">
            <SectionLabel className="!text-[11px] text-primary-strong">Your outreach this week</SectionLabel>
            <h2 id="outreach-title-mobile" className="mt-1 text-[18px] font-extrabold leading-6 text-ink">
              {week.failed ? "Your outreach this week" : titleText(toSend, week.overdue, true)}
            </h2>
            {!week.failed && week.sent !== null && week.sent + toSend > 0 && (
              <div className="mt-3 flex items-center gap-3">
                <ProgressBar value={week.sent} max={week.sent + toSend} className="h-2 flex-1" label="Messages sent this week" />
                <span className="flex-none text-[12px] font-bold text-ink-muted">{week.sent} of {week.sent + toSend} sent</span>
              </div>
            )}
            {week.failed && <CardError onRetry={week.retry} className="mt-3" />}
          </div>

          {!week.failed && toSend === 0 && (
            <div className="border-t border-surface-border px-4 py-5 text-center">
              <p className="text-[15px] font-bold text-ink">You&apos;re all caught up this week.</p>
              <ButtonLink href="/messages" className="mt-3 h-11 w-full">Open Messages</ButtonLink>
            </div>
          )}

          {!week.failed && toSend > 0 && (
            <>
              <ul aria-label="Messages to send this week">
                {rows.map(message => <MobileRow key={message.id} message={message} />)}
              </ul>
              {!showAll && toSend > MOBILE_ROWS && (
                <div className="border-t border-surface-border px-4">
                  <ShowAllButton total={toSend} onClick={() => setShowAll(true)} className="w-full" />
                </div>
              )}
              {first && (
                <div className="border-t border-surface-border px-4 py-3">
                  <Link href={messageHref(first)} className={`${BUTTON_PRIMARY} h-11 w-full`}>
                    Start with {firstName(first.client) || "the first message"}
                  </Link>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
