"use client"

import { type ReactNode } from "react"
import { AlertTriangle, Ban, CalendarPlus, Download, Info, Loader2, PauseCircle, SearchX } from "lucide-react"
import { VerificationPanel } from "@/components/manage-properties/verification-panel"
import { BUTTON_SECONDARY, Chip, Skeleton } from "@/components/dashboard/home/ui"
import { getFriendlyErrorMessage } from "@/lib/api"
import { typeChip } from "@/lib/dashboard-view"
import { PERMIT_CHECK_COPY, permitCheckStatus } from "@/lib/permit-check"
import { clientFirstName, dueChip, googleCalendarUrl, icsEvent, shortDay } from "@/lib/messages-view"
import { CelebrationEditor } from "../celebration-editor"
import { EventSuggestions } from "../event-suggestions"
import { SystemUpdateCheck } from "../system-update-check"
import type { OutreachCardState } from "../use-outreach-card"
import { FOCUS_RING, downloadImage, downloadText } from "./parts"

/** The chips above a message: due (or sent), type, New, and a failed data check. */
export function CardChips({ s, overdue, isNew, today }: { s: OutreachCardState; overdue: boolean; isNew: boolean; today: string }) {
  const card = s.card
  if (!card) return null
  const type = typeChip(card.kind, card.priority)
  const due = card.outreach_on ? dueChip({ outreach_on: card.outreach_on, overdue }, today) : null
  const check = permitCheckStatus(card)
  const checkFailed = check === "unavailable" || check === "failed"
  return (
    <div className="flex flex-wrap items-center gap-2">
      {card.contact ? (
        <Chip tone="green">Sent {shortDay(card.contact.contacted_on)}</Chip>
      ) : (
        due && <Chip tone={due.tone}>{due.label}</Chip>
      )}
      <Chip tone={type.tone}>{type.label}</Chip>
      {isNew && !card.contact && <Chip tone="blue">New</Chip>}
      {checkFailed && check && (
        <span title={PERMIT_CHECK_COPY[check].description}>
          <Chip tone="amber">{PERMIT_CHECK_COPY[check].label}</Chip>
        </span>
      )}
    </div>
  )
}

/** "Why now: …" in a light box with an orange info icon. */
export function WhyNow({ reason, tone = "gray" }: { reason: string | null | undefined; tone?: "gray" | "blue" }) {
  if (!reason) return null
  if (tone === "blue") {
    return (
      <p className="rounded-[12px] bg-chip-blue px-3.5 py-3 text-[13px] leading-[1.5] text-ink-body">
        <span className="font-extrabold uppercase tracking-[0.06em] text-chip-blue-ink">Why now · </span>
        {reason}
      </p>
    )
  }
  return (
    <div className="flex items-start gap-3 rounded-[14px] bg-note px-4 py-3.5">
      <Info className="mt-0.5 h-5 w-5 flex-none text-primary" aria-hidden="true" />
      <p className="text-sm leading-[1.55] text-ink-body">
        <span className="font-extrabold text-ink">Why now: </span>
        {reason}
      </p>
    </div>
  )
}

/** Not found, failed to load, access being checked, withdrawn, on hold, or a notice. */
export function CardNotices({ s }: { s: OutreachCardState }) {
  const { card } = s
  return (
    <>
      {s.notFound && (
        <div className="flex flex-col items-center py-8 text-center">
          <SearchX className="h-6 w-6 text-ink-muted" aria-hidden="true" />
          <p className="mt-2 text-sm font-bold text-ink">This message isn&apos;t available</p>
          <p className="mt-0.5 max-w-[280px] text-[13px] text-ink-muted">It may have been removed, or the property was transferred.</p>
        </div>
      )}
      {!!s.loadError && !s.notFound && (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-chip-red px-4 py-3 text-sm text-chip-red-ink">
          <AlertTriangle className="h-4 w-4 flex-none" aria-hidden="true" />
          <span className="font-semibold">{getFriendlyErrorMessage(s.loadError, "Couldn't load this.")}</span>
          <button type="button" onClick={s.retryLoad} className={`min-h-8 rounded-md font-bold underline underline-offset-2 ${FOCUS_RING}`}>
            Retry
          </button>
        </div>
      )}
      {card && !s.loadError && s.accessError && (
        <p role="status" className="text-[13px] text-ink-muted">
          Message access couldn&apos;t be checked.{" "}
          <button type="button" onClick={s.refreshAccess} className={`font-bold underline ${FOCUS_RING}`}>
            Retry
          </button>
        </p>
      )}
      {card && !s.loadError && card.withdrawn && !s.answeredReview && (
        <Banner icon={<Ban className="h-5 w-5 text-ink-muted" aria-hidden="true" />}>
          This update was withdrawn (transfer, system change or billing hold). Nothing to send.
        </Banner>
      )}
      {card && !s.loadError && !card.withdrawn && s.isHeld && (
        <Banner icon={<PauseCircle className="h-5 w-5 text-chip-blue-ink" aria-hidden="true" />}>
          On hold: a permit may change this system&apos;s age. Answer this home&apos;s System Update Check first; this message
          comes back afterwards, corrected if needed.
        </Banner>
      )}
      {s.notice && (
        <Banner tone={s.notice.tone === "warning" ? "amber" : "gray"} icon={<Info className="h-5 w-5" aria-hidden="true" />}>
          {s.notice.text}
        </Banner>
      )}
    </>
  )
}

function Banner({ icon, children, tone = "gray" }: { icon: ReactNode; children: ReactNode; tone?: "gray" | "amber" }) {
  return (
    <div role="status" className={`flex items-start gap-3 rounded-[14px] px-4 py-3 text-sm ${tone === "amber" ? "bg-chip-amber text-chip-amber-ink" : "bg-note text-ink-body"}`}>
      <span className="mt-0.5 flex-none">{icon}</span>
      <p className="min-w-0">{children}</p>
    </div>
  )
}

/** The existing per-kind tools: System Update Check, insurance check, celebration and local events. */
export function CardExtras({ s }: { s: OutreachCardState }) {
  const { card } = s
  if (!card || s.loadError) return null
  return (
    <>
      {card.kind === "insurance" && !card.withdrawn && (
        <VerificationPanel propertyId={card.property_id} reason="insurance_review" onResolved={s.insuranceResolved} />
      )}
      {s.review && (
        <SystemUpdateCheck review={s.review} propertyId={card.property_id} homeowner={card.homeowner || "the homeowner"} onAnswered={s.reviewAnswered} />
      )}
      {card.celebration && (
        <CelebrationEditor key={`${card.celebration.plan_id}:${card.celebration.revision}`} plan={card.celebration} onChanged={s.draftInputsChanged} />
      )}
      {!card.withdrawn && card.events && (
        <EventSuggestions
          key={`${s.itemId}:${card.events.search_id}:${card.events.selected?.candidate_id}:${card.events.status}`}
          itemId={s.itemId}
          initial={card.events}
          onChanged={s.draftInputsChanged}
        />
      )}
    </>
  )
}

/**
 * The draft area's states: checking permits, preparing, not ready (with a retry), or ready (the
 * children render it). Nothing while the card is held or withdrawn.
 */
export function DraftArea({ s, rows = 5, children }: { s: OutreachCardState; rows?: number; children: (text: string) => ReactNode }) {
  const { card } = s
  if (!card || s.loadError || card.withdrawn || s.isHeld) return null
  if (s.checking) {
    return (
      <div role="status" className="rounded-[14px] bg-note px-4 py-3.5 text-sm text-ink-body">
        {s.checkingStalled ? (
          <>
            The permit check for this home is taking longer than usual, so the message isn&apos;t ready yet.{" "}
            <button type="button" onClick={s.checkAgain} className={`font-bold text-primary-strong underline ${FOCUS_RING}`}>
              Try again
            </button>
          </>
        ) : (
          <span className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {s.permitWaitSeconds != null ? `Checking permits… about ${s.permitWaitSeconds} seconds` : "Checking permits…"}
          </span>
        )}
      </div>
    )
  }
  if (s.draftLoading) {
    return (
      <div className="space-y-2 rounded-[14px] border border-surface-border p-4" aria-busy="true">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className={`h-3.5 rounded ${i === rows - 1 ? "w-2/3" : "w-full"}`} />
        ))}
        <p role="status" className="pt-1 text-[12px] text-ink-muted">
          Preparing the message…
        </p>
      </div>
    )
  }
  if (!s.draftText) {
    return (
      <div className="rounded-[14px] bg-note px-4 py-3.5 text-sm text-ink-body">
        {s.prepareError ?? "The message hasn't been prepared yet."}{" "}
        <button type="button" onClick={s.prepareAgain} className={`font-bold text-primary-strong underline ${FOCUS_RING}`}>
          {s.prepareError ? "Try again" : "Prepare message"}
        </button>
      </div>
    )
  }
  return <>{children(s.draftText)}</>
}

/** The edit was made from an older draft: use the new one, or keep the edit. */
export function StaleEditNote({ onDiscard, onKeep }: { onDiscard: () => void; onKeep: () => void }) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] bg-chip-amber px-3.5 py-2.5 text-[13px] text-chip-amber-ink">
      <span className="font-semibold">The suggested message changed after you edited it.</span>
      <button type="button" onClick={onDiscard} className={`min-h-8 font-bold underline ${FOCUS_RING}`}>
        Use the new message
      </button>
      <button type="button" onClick={onKeep} className={`min-h-8 font-bold underline ${FOCUS_RING}`}>
        Keep my edit
      </button>
    </div>
  )
}

/** The anniversary card: its image (generated on first view), or a retry. */
export function AnniversaryImage({ s, className }: { s: OutreachCardState; className: string }) {
  const name = s.card?.homeowner || "the homeowner"
  if (s.annUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={s.annUrl} alt={`${s.anniversaryYear}-year home anniversary card for ${name}`} className={`${className} rounded-[14px] border border-surface-border object-cover`} />
    )
  }
  if (s.annError) {
    return (
      <div className={`${className} flex flex-col items-center justify-center rounded-[14px] bg-note text-center text-[13px] text-ink-muted`}>
        The card couldn&apos;t be generated right now.
        <button type="button" onClick={s.retryAnniversary} className={`mt-1 min-h-9 font-bold text-primary-strong underline ${FOCUS_RING}`}>
          Try again
        </button>
      </div>
    )
  }
  return (
    <div className={`${className} relative`} aria-busy="true">
      <Skeleton className="h-full w-full rounded-[14px]" />
      <p role="status" className="absolute inset-x-0 bottom-3 text-center text-[12px] text-ink-muted">
        Creating the card…
      </p>
    </div>
  )
}

export function anniversaryEvent(s: OutreachCardState) {
  const card = s.card
  if (!card?.outreach_on || s.anniversaryYear == null) return null
  const title = `${card.homeowner || "Client"}'s ${s.anniversaryYear}-year home anniversary`
  const details = `Send ${clientFirstName(card.homeowner)} the anniversary message and card. ${card.address}`
  return { title, day: card.outreach_on, details, uid: card.item_id }
}

/** Apple Calendar (an .ics download) and Google Calendar (a link), side by side. */
export function CalendarButtons({ s, className = "h-11" }: { s: OutreachCardState; className?: string }) {
  const event = anniversaryEvent(s)
  if (!event) return null
  const downloadIcs = () =>
    downloadText(`anniversary-${event.uid}.ics`, icsEvent({ uid: event.uid, title: event.title, day: event.day, description: event.details, now: new Date() }), "text/calendar")
  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={downloadIcs} className={`${BUTTON_SECONDARY} ${className}`}>
        <CalendarPlus className="h-4 w-4" aria-hidden="true" />
        Apple Calendar
        <span className="sr-only"> (downloads an .ics file)</span>
      </button>
      <a href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" className={`${BUTTON_SECONDARY} ${className}`}>
        <CalendarPlus className="h-4 w-4" aria-hidden="true" />
        Google Calendar
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </div>
  )
}

export function DownloadCardButton({ s, className = "h-10" }: { s: OutreachCardState; className?: string }) {
  if (!s.annUrl) return null
  const url = s.annUrl
  return (
    <button type="button" onClick={() => downloadImage(url, `anniversary-card-${s.itemId}.png`)} className={`${BUTTON_SECONDARY} ${className}`}>
      <Download className="h-4 w-4" aria-hidden="true" />
      Download card
    </button>
  )
}
