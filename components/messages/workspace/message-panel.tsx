"use client"

import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { Check, ChevronRight, Copy, Loader2 } from "lucide-react"
import { BUTTON_PRIMARY, BUTTON_SECONDARY, Chip, Skeleton } from "@/components/dashboard/home/ui"
import type { OutreachMonthItem } from "@/lib/api"
import { clientFirstName, isTwoStep, pluralTrade, shortDay } from "@/lib/messages-view"
import { permitCheckKey, useOutreachCard, type OutreachCardState } from "../use-outreach-card"
import {
  AnniversaryImage,
  CalendarButtons,
  CardChips,
  CardExtras,
  CardNotices,
  DownloadCardButton,
  DraftArea,
  StaleEditNote,
  WhyNow,
} from "./card-sections"
import { ContractorResults, FOCUS_RING, FieldLabel, StepBadge, Switch, canCopyImages, useContractors, useDraftEdit } from "./parts"
import type { SentMeta } from "./use-messages"

export interface PanelActions {
  today: string
  /** Show a toast. */
  toast: (text: string) => void
  /** Mark sent (with Undo); `copied` when the text was copied in the same tap. */
  markSent: (meta: SentMeta, copied: boolean) => void
  /** Lists may be out of date (contacted, withdrawn, held…). */
  onChanged: () => void
}

export function metaOf(s: OutreachCardState, item?: OutreachMonthItem | null): SentMeta | null {
  const card = s.card
  if (!card) return null
  return {
    item_id: card.item_id,
    property_id: card.property_id,
    address: card.address,
    homeowner: card.homeowner,
    title: card.title,
    kind: card.kind,
    outreach_on: card.outreach_on ?? item?.outreach_on ?? null,
    month: card.month,
  }
}

/**
 * Copying for one message: the draft (or the Realtor's edit of it), with the anniversary card image
 * when there is one. Returns the button handlers and the manual-copy state.
 */
function useMessageCopy(s: OutreachCardState, actions: PanelActions, edit: ReturnType<typeof useDraftEdit>, item?: OutreachMonthItem | null) {
  const [manual, setManual] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const withCard = s.anniversaryYear != null && !!s.annUrl

  const run = (andMark: boolean) => {
    // Started inside the tap: iOS needs the request to begin there.
    const image = withCard && canCopyImages() ? s.annUrl : null
    setManual(false)
    void s.copy(edit.edit, image).then((result) => {
      if (result.status === "manual") {
        setManual(true)
        textareaRef.current?.focus()
        textareaRef.current?.select()
        return
      }
      if (result.status !== "copied") return
      if (withCard && !result.image) setImageFailed(true)
      const meta = metaOf(s, item)
      if (andMark && meta) actions.markSent(meta, true)
      else actions.toast(withCard && result.image ? "Message and card copied" : "Message copied")
    })
  }
  return { run, manual, imageFailed, textareaRef, withCard }
}

function ManualCopyHint({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <p role="status" className="text-[13px] font-semibold text-chip-amber-ink">
      Couldn&apos;t copy automatically. The text is selected: press Ctrl/Cmd+C.
    </p>
  )
}

/** The editable draft: "MESSAGE TO MARIA — EDIT BEFORE SENDING". */
function DraftEditor({
  s,
  edit,
  textareaRef,
  label,
  rows = 9,
}: {
  s: OutreachCardState
  edit: ReturnType<typeof useDraftEdit>
  textareaRef: React.RefObject<HTMLTextAreaElement | null>
  label: string
  rows?: number
}) {
  const id = useId()
  return (
    <div className="space-y-2">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {edit.stale && <StaleEditNote onDiscard={edit.discard} onKeep={edit.keep} />}
      <textarea
        id={id}
        ref={textareaRef}
        rows={rows}
        value={edit.value}
        onChange={(e) => edit.setValue(e.target.value)}
        disabled={s.copyBusy}
        className="block w-full resize-y rounded-[14px] border border-control-border bg-control px-4 py-3 text-[15px] leading-[1.6] text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
      />
      {edit.edit && !edit.stale && <p className="text-[12px] text-ink-muted">Edited. Your changes stay while you move between messages.</p>}
    </div>
  )
}

/** Contractors on request: the dashed box for single-step messages. */
function ContractorBox({ s, first, toast }: { s: OutreachCardState; first: string; toast: (text: string) => void }) {
  const contractors = useContractors(s.itemId, s.markWithdrawn, s.showNotFound)
  const [manualText, setManualText] = useState<string | null>(null)
  const result = contractors.result
  return (
    <section aria-label="Contractor recommendations" className="space-y-3 rounded-[16px] border border-dashed border-control-border p-4">
      <div>
        <p className="text-sm font-bold text-ink">Contractor recommendations</p>
        <p className="text-[13px] text-ink-muted">Share only if {first} asks for them.</p>
      </div>
      {!result && !contractors.loading && !contractors.error && (
        <button type="button" onClick={contractors.load} className={`${BUTTON_SECONDARY} h-10`}>
          Show contractor recommendations
        </button>
      )}
      {result && result.contractors.length > 0 && (
        <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-ink-muted">
          {result.contractors.length} {pluralTrade(result.trade)}
        </p>
      )}
      <ContractorResults state={contractors} onCopied={() => toast("Contractors copied")} onManual={setManualText} copyClassName={`${BUTTON_SECONDARY} h-10`} />
      {manualText && <ManualText text={manualText} />}
    </section>
  )
}

function ManualText({ text }: { text: string }) {
  const ref = useRef<HTMLTextAreaElement | null>(null)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  return (
    <div className="space-y-1">
      <p role="status" className="text-[13px] font-semibold text-chip-amber-ink">
        Couldn&apos;t copy automatically. The text is selected: press Ctrl/Cmd+C.
      </p>
      <textarea ref={ref} readOnly value={text} rows={5} aria-label="Text to copy" className="w-full rounded-[12px] border border-control-border bg-control p-3 text-[13px] text-ink" />
    </div>
  )
}

/** Step 2 of a two-step message: contractors, only once the client said yes. */
function StepTwo({ s, first, toast }: { s: OutreachCardState; first: string; toast: (text: string) => void }) {
  const [yes, setYes] = useState(false)
  const contractors = useContractors(s.itemId, s.markWithdrawn, s.showNotFound)
  const [manualText, setManualText] = useState<string | null>(null)
  const switchId = useId()
  const toggle = (next: boolean) => {
    setYes(next)
    // A paid lookup: only on this explicit tap.
    if (next) contractors.load()
  }
  return (
    <section aria-label="Step 2" className="space-y-3 rounded-[16px] border border-surface-border p-4">
      <div className="flex items-center gap-2">
        <StepBadge n={2} tone="gray" />
        <p className="text-sm font-bold text-ink">Send only if {first} says yes</p>
      </div>
      <Switch id={switchId} checked={yes} onChange={toggle} label={`${first} said yes`} />
      {yes && (
        <>
          {contractors.result && contractors.result.contractors.length > 0 && (
            <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-ink-muted">
              {contractors.result.contractors.length} local {pluralTrade(contractors.result.trade)}
            </p>
          )}
          <ContractorResults state={contractors} onCopied={() => toast("Contractors copied")} onManual={setManualText} copyClassName={`${BUTTON_PRIMARY} h-10`} />
          {manualText && <ManualText text={manualText} />}
        </>
      )}
    </section>
  )
}

/** The message's body: chips, title, Why now, the draft (one or two steps), contractors, anniversary tools. */
function MessageBody({
  s,
  item,
  actions,
  copier,
  edit,
  headingLevel,
}: {
  s: OutreachCardState
  item?: OutreachMonthItem | null
  actions: PanelActions
  copier: ReturnType<typeof useMessageCopy>
  edit: ReturnType<typeof useDraftEdit>
  headingLevel: "h2" | "h3"
}) {
  const card = s.card
  const Heading = headingLevel
  if (s.isLoading || (card && s.accessPending && !s.accessError)) return <PanelSkeleton />
  if (!card) return <CardNotices s={s} />
  const first = clientFirstName(card.homeowner)
  const twoStep = isTwoStep(card)
  const label = s.review ? `Question for ${first} (optional)` : `Message to ${first} — edit before sending`
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <CardChips s={s} overdue={item?.overdue ?? false} isNew={item?.new ?? false} today={actions.today} />
        <Heading className="text-[22px] font-extrabold leading-[1.25] text-ink">{card.title}</Heading>
        <p className="text-sm text-ink-muted">
          To {card.homeowner || "the homeowner"}
          {card.address ? ` · ${card.address}` : ""}
        </p>
      </div>
      <WhyNow reason={card.reason ?? item?.reason} />
      <CardNotices s={s} />
      <CardExtras s={s} />
      <DraftArea s={s} rows={6}>
        {() =>
          twoStep && !s.review ? (
            <div className="space-y-4">
              <section aria-label="Step 1" className="space-y-3 rounded-[16px] border border-surface-border p-4">
                <div className="flex items-center gap-2">
                  <StepBadge n={1} tone="orange" />
                  <p className="text-sm font-bold text-ink">Send first</p>
                  {s.copied && <Chip tone="green">Copied</Chip>}
                </div>
                <DraftEditor s={s} edit={edit} textareaRef={copier.textareaRef} label={label} rows={7} />
                <ManualCopyHint show={copier.manual} />
                <button type="button" onClick={() => copier.run(false)} disabled={s.copyBusy} className={`${BUTTON_SECONDARY} h-10`}>
                  {s.copyBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  Copy
                </button>
              </section>
              <StepTwo s={s} first={first} toast={actions.toast} />
            </div>
          ) : (
            <div className="space-y-2">
              <DraftEditor s={s} edit={edit} textareaRef={copier.textareaRef} label={label} />
              <ManualCopyHint show={copier.manual} />
              {s.copyError && <p role="alert" className="text-[13px] text-chip-red-ink">{s.copyError}</p>}
            </div>
          )
        }
      </DraftArea>
      {s.anniversaryYear != null && !card.withdrawn && (
        <section aria-label="Anniversary card" className="space-y-3">
          <FieldLabel>{s.anniversaryYear}-year anniversary card — auto-generated</FieldLabel>
          <AnniversaryImage s={s} className="aspect-[4/3] w-full max-w-[420px]" />
          <div className="flex flex-wrap gap-2">
            {s.draftText && s.annUrl && (
              <button type="button" onClick={() => copier.run(false)} disabled={s.copyBusy} className={`${BUTTON_SECONDARY} h-10`}>
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy message + card
              </button>
            )}
            {(!canCopyImages() || copier.imageFailed) && <DownloadCardButton s={s} />}
          </div>
          {copier.imageFailed && <p className="text-[13px] text-ink-muted">This browser copied the message only. Download the card to attach it.</p>}
          <FieldLabel>Add to calendar</FieldLabel>
          <div className="max-w-[420px]">
            <CalendarButtons s={s} className="h-10" />
          </div>
        </section>
      )}
      {card.recommendations_available && !card.withdrawn && !twoStep && <ContractorBox s={s} first={first} toast={actions.toast} />}
    </div>
  )
}

export function PanelSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <span role="status" className="sr-only">Loading message</span>
      <div className="flex gap-2">
        <Skeleton className="h-6 w-40 rounded-full" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <Skeleton className="h-7 w-3/4 rounded" />
      <Skeleton className="h-4 w-1/2 rounded" />
      <Skeleton className="h-16 w-full rounded-[14px]" />
      <Skeleton className="h-3 w-56 rounded" />
      <Skeleton className="h-52 w-full rounded-[14px]" />
    </div>
  )
}

function ActionButtons({ s, copier, compact }: { s: OutreachCardState; copier: ReturnType<typeof useMessageCopy>; compact?: boolean }) {
  const canCopy = !!s.card && !s.card.withdrawn && !s.isHeld && !!s.draftText && !s.loadError
  return (
    <>
      {s.sendable && (
        <button type="button" onClick={() => copier.run(true)} disabled={!canCopy || s.copyBusy} className={`${BUTTON_PRIMARY} ${compact ? "h-10" : "h-11"} disabled:opacity-50`}>
          {s.copyBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
          {copier.withCard ? "Copy message + card & mark contacted" : "Copy & mark contacted"}
        </button>
      )}
      {canCopy && (
        <button type="button" onClick={() => copier.run(false)} disabled={s.copyBusy} className={`${BUTTON_SECONDARY} ${compact ? "h-10" : "h-11"}`}>
          <Copy className="h-4 w-4" aria-hidden="true" />
          Copy only
        </button>
      )}
    </>
  )
}

/**
 * The selected message (desktop middle column): scrolls on its own, with the action bar pinned to
 * the column's bottom. `copyRef` lets the page's C shortcut copy it.
 */
export function MessagePanel({
  itemId,
  item,
  actions,
  next,
  onNext,
  copyRef,
  footer,
}: {
  itemId: string
  item?: OutreachMonthItem | null
  actions: PanelActions
  next: { name: string; date: string } | null
  onNext: () => void
  copyRef: React.MutableRefObject<(() => void) | null>
  /** Shown at the end of the scrolling area (the client panel, below 1280px). */
  footer?: ReactNode
}) {
  const s = useOutreachCard(itemId, { listedCheck: item ? permitCheckKey(item) : undefined, onChanged: actions.onChanged })
  const edit = useDraftEdit(itemId, s.draftText)
  const copier = useMessageCopy(s, actions, edit, item)
  const canCopy = !!s.card && !s.card.withdrawn && !s.isHeld && !!s.draftText && !s.loadError

  const runRef = useRef(copier.run)
  useEffect(() => {
    runRef.current = copier.run
  })
  useEffect(() => {
    copyRef.current = canCopy ? () => runRef.current(false) : null
    return () => {
      copyRef.current = null
    }
  }, [canCopy, copyRef])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1 overflow-y-auto p-6">
        <MessageBody s={s} item={item} actions={actions} copier={copier} edit={edit} headingLevel="h2" />
        {footer}
      </div>
      <div className="flex flex-none flex-wrap items-center gap-2 border-t border-surface-border bg-surface px-6 py-4">
        <ActionButtons s={s} copier={copier} />
        {next && (
          <button type="button" onClick={onNext} className={`ml-auto inline-flex min-h-10 items-center gap-1 rounded-md text-sm font-semibold text-ink-muted hover:text-ink ${FOCUS_RING}`}>
            Next: {next.name} · {shortDay(next.date)}
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}

/** One of a client's messages, stacked in the By client view: the same body with its own actions. */
export function StackedMessage({ itemId, item, actions }: { itemId: string; item?: OutreachMonthItem | null; actions: PanelActions }) {
  const s = useOutreachCard(itemId, { listedCheck: item ? permitCheckKey(item) : undefined, onChanged: actions.onChanged })
  const edit = useDraftEdit(itemId, s.draftText)
  const copier = useMessageCopy(s, actions, edit, item)
  return (
    <article className="space-y-4 rounded-[20px] border border-surface-border p-5">
      <MessageBody s={s} item={item} actions={actions} copier={copier} edit={edit} headingLevel="h3" />
      <div className="flex flex-wrap gap-2">
        <ActionButtons s={s} copier={copier} compact />
      </div>
    </article>
  )
}
