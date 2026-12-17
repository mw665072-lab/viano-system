"use client"
import { CelebrationEditor } from "./celebration-editor"
import { EventSuggestions } from "./event-suggestions"
import { VerificationPanel } from "@/components/manage-properties/verification-panel"

import React, { useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import {
  AlertTriangle,
  Ban,
  CalendarDays,
  Check,
  Copy,
  Gift,
  Globe,
  Info,
  Loader2,
  MessageSquareText,
  PauseCircle,
  SearchX,
  X,
} from "lucide-react"
import { getFriendlyErrorMessage, type OutreachCard } from "@/lib/api"
import { formatDay, selectContents } from "@/lib/outreach-dates"
import { Skeleton } from "@/components/ui/skeleton"
import { KindBadge } from "./kind-badge"
import { ContactedChip, StatusBadges, VerificationChip } from "./status-badges"
import { MarkContacted } from "./mark-contacted"
import { RecommendationsSection } from "./recommendations-section"
import { SystemUpdateCheck } from "./system-update-check"
import { permitCheckKey as cardPermitCheckKey, useOutreachCard } from "./use-outreach-card"

const FONT = { fontFamily: "Manrope, sans-serif" }

const SECTION_HEADING =
  "flex items-center gap-2 mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400"

export interface MessageCardFlags {
  overdue?: boolean
  isNew?: boolean
  /**
   * The permit check the list is showing for this update (permitCheckKey). When the card learns a
   * different one (the check finished, or preparing the message changed it), the card asks the page
   * to refetch so the list matches.
   */
  permitCheck?: string | null
}

/** What the list and the card compare: the live check status (or, from an older backend, its basis). */
export function permitCheckKey(source: { verification?: OutreachCard["verification"] }): string | null {
  return cardPermitCheckKey(source)
}

interface MessageCardProps {
  /** The update to show; null keeps the card closed. */
  itemId: string | null
  /** Overdue / New, when the list that opened the card flagged them. */
  flags?: MessageCardFlags
  onClose: () => void
  /** Something changed server-side (contacted, withdrawn): the page should refetch its list. */
  onChanged?: () => void
}

/**
 * The Messages card: why the update is due, the homeowner draft to copy, contractor recommendations
 * on request, and Mark contacted. A bottom sheet on mobile and a centered modal on larger screens.
 *
 * Built only on the /api/outreach endpoints. It never calls the legacy touchpoint detail endpoint
 * (which calls Google Places on every open).
 */
export function MessageCard({ itemId, flags, onClose, onChanged }: MessageCardProps) {
  const open = itemId != null

  // Escape to close + lock background scroll while open.
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  if (!itemId || typeof document === "undefined") return null

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="message-card-title">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative w-full sm:max-w-2xl max-h-[92vh] supports-[height:100dvh]:max-h-[92dvh] flex flex-col bg-white dark:bg-[#161616] rounded-t-2xl sm:rounded-2xl shadow-2xl border border-gray-100 dark:border-white/10 overflow-hidden"
        style={FONT}
      >
        {/* Remount per item: per-open state and the once-per-open guards reset with it. */}
        <MessageCardBody key={itemId} itemId={itemId} flags={flags} onClose={onClose} onChanged={onChanged} />
      </div>
    </div>,
    document.body,
  )
}

function MessageCardBody({
  itemId,
  flags,
  onChanged,
  onClose,
}: {
  itemId: string
  flags?: MessageCardFlags
  onClose: () => void
  onChanged?: () => void
}) {
  const s = useOutreachCard(itemId, { listedCheck: flags?.permitCheck, onChanged })
  const {
    card, loadError, isLoading, notFound, accessPending, accessError, refreshAccess, notice, checking, checkingStalled,
    permitWaitSeconds, isHeld, draftLoading, draftText, prepareError, review, answeredReview, copyBusy, copied, copyError,
    manualCopy, anniversaryYear, annUrl, annError, markWithdrawn, showNotFound,
  } = s
  const draftRef = useRef<HTMLParagraphElement | null>(null)

  // Clipboard blocked: select the draft so the Realtor can press and hold to copy.
  useEffect(() => {
    if (manualCopy) selectContents(draftRef.current)
  }, [manualCopy, card?.draft.text])

  const handleCopy = () => { void s.copy() }

  return (
    <>
      {/* Header */}
      <div className="flex items-start gap-3 px-5 sm:px-6 py-4 border-b border-gray-100 dark:border-white/10">
        <div className="min-w-0 flex-1">
          {isLoading || accessPending ? (
            <div className="space-y-2">
              <Skeleton className="h-5 w-48 rounded" />
              <Skeleton className="h-3 w-56 rounded" />
            </div>
          ) : card && !loadError ? (
            <>
              <h2 id="message-card-title" className="text-base sm:text-lg font-bold text-[#0C1D38] dark:text-white leading-tight break-words">
                {card.title}
              </h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400 break-words">
                {[card.homeowner, card.address].filter(Boolean).join(" • ")}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                {card.outreach_on && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 mr-1">
                    <CalendarDays className="w-3.5 h-3.5" />
                    {formatDay(card.outreach_on, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                  </span>
                )}
                <KindBadge kind={card.kind} />
                <StatusBadges overdue={flags?.overdue && !card.contact} isNew={flags?.isNew && !card.contact} />
                <VerificationChip source={card} />
                {card.contact && (
                  <ContactedChip label={`Contacted on ${formatDay(card.contact.contacted_on, { month: "short", day: "numeric" })}`} />
                )}
              </div>
            </>
          ) : (
            <h2 id="message-card-title" className="text-base sm:text-lg font-bold text-[#0C1D38] dark:text-white leading-tight">
              Update
            </h2>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex-shrink-0 w-10 h-10 -mr-2 -mt-1 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {card?.kind === 'insurance' && !card.withdrawn && <VerificationPanel propertyId={card.property_id} reason="insurance_review" onResolved={s.insuranceResolved} />}
      {accessPending && <p role="status" className="p-5 text-sm text-gray-500">{accessError
        ? <>Message access could not be checked. <button type="button" onClick={refreshAccess} className="underline">Retry access check</button></>
        : 'Refreshing message access…'}</p>}
      {/* Body */}
      <div hidden={accessPending} className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-5">
        {isLoading && (
          <div className="space-y-5" aria-busy="true">
            <div className="space-y-2">
              <Skeleton className="h-3 w-24 rounded" />
              <Skeleton className="h-20 w-full rounded-xl" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-32 rounded" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>
          </div>
        )}

        {notFound && (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-white/10 flex items-center justify-center mb-2">
              <SearchX className="w-5 h-5 text-gray-500 dark:text-gray-400" />
            </div>
            <p className="text-sm font-semibold text-[#0C1D38] dark:text-white">This update isn&apos;t available</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 max-w-[280px]">
              It may have been removed, or the property was transferred.
            </p>
          </div>
        )}

        {!!loadError && !notFound && (
          <div className="flex items-start gap-3 py-4 px-4 bg-red-50 dark:bg-red-500/10 rounded-xl border border-red-100 dark:border-red-500/30" role="alert">
            <AlertTriangle className="w-5 h-5 text-red-500 dark:text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-red-600 dark:text-red-400">
                {getFriendlyErrorMessage(loadError, "We couldn't load this update. Please try again.")}
              </p>
              <button
                type="button"
                onClick={s.retryLoad}
                className="mt-1 min-h-10 text-xs font-semibold text-red-700 dark:text-red-300 underline underline-offset-2"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {card && !loadError && (
          <>
            {card.withdrawn && !answeredReview && (
              <div className="flex items-start gap-3 py-3.5 px-4 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5" role="status">
                <Ban className="w-5 h-5 text-gray-500 dark:text-gray-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700 dark:text-gray-200">
                  This update was withdrawn (transfer, system change or billing hold). Nothing to send.
                </p>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className={`flex items-start gap-3 py-3.5 px-4 rounded-xl border ${
                  notice.tone === "warning"
                    ? "border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10"
                    : "border-blue-100 dark:border-blue-500/20 bg-blue-50/60 dark:bg-blue-500/10"
                }`}
              >
                <Info className={`w-5 h-5 flex-shrink-0 mt-0.5 ${notice.tone === "warning" ? "text-amber-600 dark:text-amber-400" : "text-blue-500"}`} />
                <p className="text-sm text-[#0C1D38] dark:text-gray-100">{notice.text}</p>
              </div>
            )}

            {/* Why it's due */}
            {card.reason && (
              <section>
                <h3 className={SECTION_HEADING}>
                  <Info className="w-4 h-4 text-blue-500" />
                  Why it&apos;s due
                </h3>
                <div className="rounded-xl border border-blue-100 dark:border-blue-500/20 bg-blue-50/60 dark:bg-blue-500/10 p-4">
                  <p className="text-sm leading-relaxed text-[#0C1D38] dark:text-gray-100 whitespace-pre-wrap break-words">{card.reason}</p>
                </div>
              </section>
            )}

            {/* System Update Check: the question and its answer */}
            {review && (
              <SystemUpdateCheck
                review={review}
                propertyId={card.property_id}
                homeowner={card.homeowner || "the homeowner"}
                onAnswered={s.reviewAnswered}
              />
            )}

            {/* On hold for a System Update Check */}
            {!card.withdrawn && isHeld && (
              <div className="flex items-start gap-3 py-3.5 px-4 rounded-xl border border-teal-200 dark:border-teal-500/30 bg-teal-50 dark:bg-teal-500/10" role="status">
                <PauseCircle className="w-5 h-5 text-teal-600 dark:text-teal-300 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-[#0C1D38] dark:text-gray-100">
                  This update is on hold: PropertyLens shows a permit that may change this system&apos;s age. Answer the
                  System Update Check in this home&apos;s updates first; this update comes back afterwards, corrected if
                  needed.
                </p>
              </div>
            )}

            {card.celebration && <CelebrationEditor key={`${card.celebration.plan_id}:${card.celebration.revision}`} plan={card.celebration} onChanged={s.draftInputsChanged} />}
            {!card.withdrawn && card.events && <EventSuggestions key={`${itemId}:${card.events.search_id}:${card.events.selected?.candidate_id}:${card.events.status}`} itemId={itemId} initial={card.events} onChanged={s.draftInputsChanged} />}

            {/* Message to the homeowner (a System Update Check offers an optional question instead) */}
            {!card.withdrawn && !isHeld && (
              <section>
                <h3 className={SECTION_HEADING}>
                  <MessageSquareText className="w-4 h-4 text-orange-500" />
                  {review
                    ? `Question for ${card.homeowner || "the homeowner"} (optional)`
                    : `Message to ${card.homeowner || "the homeowner"}`}
                </h3>

                {checking && (
                  <div className="rounded-xl border border-gray-100 dark:border-white/10 bg-gray-50/70 dark:bg-white/5 p-4" role="status">
                    {checkingStalled ? (
                      <>
                        <p className="text-sm text-gray-600 dark:text-gray-300">
                          The permit check for this home is taking longer than usual, so the message isn&apos;t ready yet. Try again in a minute.
                        </p>
                        <button
                          type="button"
                          onClick={s.checkAgain}
                          className="mt-1 min-h-10 text-xs font-semibold text-orange-600 dark:text-orange-400 underline underline-offset-2"
                        >
                          Try again
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                          <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
                          {permitWaitSeconds != null
                            ? `Checking permits… about ${permitWaitSeconds} ${permitWaitSeconds === 1 ? "second" : "seconds"}`
                            : "Checking permits…"}
                        </p>
                        <p className="mt-1 pl-6 text-xs text-gray-500 dark:text-gray-400">
                          The message is prepared for this home once the check finishes.
                        </p>
                      </>
                    )}
                  </div>
                )}

                {draftLoading && (
                  <div className="rounded-xl border border-gray-100 dark:border-white/10 bg-gray-50/70 dark:bg-white/5 p-4 space-y-2" aria-busy="true">
                    <Skeleton className="h-3.5 w-full rounded" />
                    <Skeleton className="h-3.5 w-11/12 rounded" />
                    <Skeleton className="h-3.5 w-4/5 rounded" />
                    <Skeleton className="h-3.5 w-2/3 rounded" />
                    <p className="pt-1 text-[11px] text-gray-400 dark:text-gray-500">Preparing the message…</p>
                  </div>
                )}

                {!checking && !draftLoading && draftText && (
                  <>
                    <div className="rounded-xl border border-gray-100 dark:border-white/10 bg-gray-50/70 dark:bg-white/5 p-4">
                      <p ref={draftRef} className="text-sm leading-relaxed text-[#0C1D38] dark:text-gray-100 whitespace-pre-wrap break-words select-text">
                        {draftText}
                      </p>
                    </div>
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={handleCopy}
                        disabled={copyBusy}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-5 text-sm font-semibold rounded-xl border border-gray-200 dark:border-white/10 text-[#0C1D38] dark:text-gray-100 bg-white dark:bg-[#1a1a1a] hover:bg-gray-50 dark:hover:bg-white/5 transition-colors disabled:opacity-70"
                      >
                        {copyBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : copied ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                        {copied ? "Copied" : "Copy message"}
                      </button>
                      {manualCopy && (
                        <p className="mt-2 text-xs text-amber-700 dark:text-amber-400" role="status">
                          Couldn&apos;t copy automatically. Press and hold to copy.
                        </p>
                      )}
                      {copyError && (
                        <p className="mt-2 text-xs text-red-600 dark:text-red-400" role="alert">
                          {copyError}
                        </p>
                      )}
                    </div>
                  </>
                )}

                {!checking && !draftLoading && !draftText && (
                  <div className="rounded-xl border border-gray-100 dark:border-white/10 bg-gray-50/70 dark:bg-white/5 p-4">
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                      {prepareError ?? "The message hasn't been prepared yet."}
                    </p>
                    <button
                      type="button"
                      onClick={s.prepareAgain}
                      className="mt-1 min-h-10 text-xs font-semibold text-orange-600 dark:text-orange-400 underline underline-offset-2"
                    >
                      {prepareError ? "Try again" : "Prepare message"}
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Anniversary card */}
            {anniversaryYear != null && (
              <section>
                <h3 className={SECTION_HEADING}>
                  <Gift className="w-4 h-4 text-pink-500" />
                  {anniversaryYear}-year anniversary card
                </h3>
                <div className="rounded-xl border border-gray-100 dark:border-white/10 bg-gray-50/70 dark:bg-white/5 p-4">
                  {!annUrl && !annError && (
                    <div className="flex flex-col items-center">
                      <Skeleton className="w-full max-w-xs aspect-square rounded-xl" />
                      <Skeleton className="mt-3 h-3 w-56 max-w-full rounded" />
                      <p className="mt-2 text-[11px] text-gray-400 dark:text-gray-500 text-center">
                        Creating a personalized card… this can take a few seconds.
                      </p>
                    </div>
                  )}
                  {annUrl && (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={annUrl}
                        alt={`${anniversaryYear}-year anniversary card for ${card.homeowner || "the homeowner"}`}
                        className="w-full max-w-xs mx-auto rounded-xl border border-gray-100 dark:border-white/10 shadow-sm"
                        loading="lazy"
                      />
                      <div className="mt-3 flex items-center justify-center">
                        <a
                          href={annUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 min-h-10 px-3 text-xs font-medium rounded-lg border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          Open full size
                        </a>
                      </div>
                    </>
                  )}
                  {!annUrl && annError && (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <p className="text-xs text-gray-500 dark:text-gray-400">The card couldn&apos;t be generated right now.</p>
                      <button
                        type="button"
                        onClick={s.retryAnniversary}
                        className="mt-1 min-h-10 text-xs font-semibold text-orange-600 dark:text-orange-400 underline underline-offset-2"
                      >
                        Try again
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Contractor recommendations: on request only */}
            {card.recommendations_available && !card.withdrawn && (
              <RecommendationsSection
                itemId={itemId}
                homeowner={card.homeowner || "the homeowner"}
                onWithdrawn={markWithdrawn}
                onNotFound={showNotFound}
              />
            )}
          </>
        )}
      </div>

      {/* Footer: Mark contacted (pending, not withdrawn) */}
      {!accessPending && card && !loadError && !card.withdrawn && !card.contact && !review && !isHeld && (
        <div className="px-5 sm:px-6 py-3 border-t border-gray-100 dark:border-white/10 bg-white dark:bg-[#161616] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <MarkContacted
            itemId={itemId}
            homeowner={card.homeowner || "the homeowner"}
            disabledReason={draftText ? undefined : "Available once the message is ready"}
            onContacted={s.contacted}
            onAlreadyContacted={s.alreadyContacted}
            onWithdrawn={markWithdrawn}
            onNotFound={showNotFound}
          />
        </div>
      )}
    </>
  )
}

export default MessageCard
