"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Gift,
  Handshake,
  Hammer,
  Info,
  Loader2,
  Pencil,
  Share2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  Wrench,
  type LucideIcon,
} from "lucide-react"
import { useHideMobileChrome } from "@/common/mobile-shell/chrome"
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CardError, Chip, ProgressBar, Skeleton } from "@/components/dashboard/home/ui"
import type { OutreachContactedItem, OutreachMonthItem } from "@/lib/api"
import { selectContents } from "@/lib/outreach-dates"
import { clientFirstName, dayLabel, isOverdue, isTwoStep, monthProgress, monthRange, shortDay } from "@/lib/messages-view"
import { permitCheckKey, useOutreachCard, type OutreachCardState } from "../use-outreach-card"
import { AnniversaryImage, CalendarButtons, CardExtras, CardNotices, DownloadCardButton, DraftArea, StaleEditNote, WhyNow } from "./card-sections"
import { metaOf } from "./message-panel"
import {
  Avatar,
  ContractorResults,
  FOCUS_RING,
  FieldLabel,
  StepBadge,
  Switch,
  ToastViewport,
  ViewTabs,
  canCopyImages,
  canShare,
  useContractors,
  useDraftEdit,
} from "./parts"
import { QueueSkeleton, SentRow } from "./queue-column"
import { SentDetail } from "./side-panels"
import type { MessagesPageState } from "./use-messages"

const KIND_ICONS: Record<string, LucideIcon> = {
  system_alert: Wrench,
  system_update: ClipboardCheck,
  anniversary: Gift,
  celebration: Gift,
  check_in: Handshake,
  insurance: ShieldCheck,
  home_value: TrendingUp,
  maintenance: Hammer,
  negotiated_win: Trophy,
  intro: Sparkles,
}

// Opening a message from the list pushes a history entry, so "‹ Messages" can go back to it.
let openedFromList = false

/** True once `ref` has come near the screen (cards load their message only then). */
function useSeen(ref: React.RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setSeen(true)
    }, { rootMargin: "300px 0px" })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, seen])
  return seen || typeof IntersectionObserver === "undefined"
}

/** Copy, Share and the manual fallback for one message on a phone. */
function useMobileCopy(s: OutreachCardState, edit: ReturnType<typeof useDraftEdit>, toast: (text: string) => void) {
  const [manual, setManual] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const textRef = useRef<HTMLElement | null>(null)
  const withCard = s.anniversaryYear != null && !!s.annUrl
  const copy = () => {
    const image = withCard && canCopyImages() ? s.annUrl : null
    setManual(false)
    void s.copy(edit.edit, image).then((result) => {
      if (result.status === "manual") {
        setManual(true)
        const el = textRef.current
        if (el instanceof HTMLTextAreaElement) el.select()
        else selectContents(el)
        return
      }
      if (result.status !== "copied") return
      if (withCard && !result.image) setImageFailed(true)
      toast(withCard && result.image ? "Message and card copied" : "Message copied")
    })
  }
  const share = () => {
    const text = edit.value
    if (!text || !canShare()) return
    navigator.share({ text }).catch(() => {})
  }
  return { copy, share, manual, imageFailed, textRef, withCard }
}

/** "SUGGESTED MESSAGE" with a pencil that turns the text into a textarea in place. */
function SuggestedMessage({
  edit,
  textRef,
  label = "Suggested message",
  badge,
}: {
  edit: ReturnType<typeof useDraftEdit>
  textRef: React.MutableRefObject<HTMLElement | null>
  label?: ReactNode
  badge?: ReactNode
}) {
  const [editing, setEditing] = useState(false)
  const id = useId()
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {badge}
        <span id={`${id}-label`} className="flex-1 text-[12px] font-bold uppercase tracking-[0.08em] text-ink-muted">
          {label}
        </span>
        <button
          type="button"
          aria-label={editing ? "Done editing" : "Edit message"}
          aria-pressed={editing}
          onClick={() => setEditing((v) => !v)}
          className={`flex h-9 w-9 flex-none items-center justify-center rounded-full border border-control-border bg-control text-ink hover:bg-control-hover ${FOCUS_RING}`}
        >
          {editing ? <Check className="h-4 w-4" aria-hidden="true" /> : <Pencil className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      {edit.stale && <StaleEditNote onDiscard={edit.discard} onKeep={edit.keep} />}
      {editing ? (
        <textarea
          ref={(el) => {
            textRef.current = el
          }}
          aria-labelledby={`${id}-label`}
          autoFocus
          rows={8}
          value={edit.value}
          onChange={(e) => edit.setValue(e.target.value)}
          className="block w-full resize-y rounded-[14px] border border-primary bg-control px-3.5 py-3 text-[15px] leading-[1.55] text-ink outline-none focus:ring-2 focus:ring-primary/30"
        />
      ) : (
        <p
          ref={(el) => {
            textRef.current = el
          }}
          aria-labelledby={`${id}-label`}
          className="whitespace-pre-wrap break-words rounded-[14px] bg-note px-3.5 py-3 text-[15px] leading-[1.55] text-ink"
        >
          {edit.value}
        </p>
      )}
      {edit.edit && !edit.stale && !editing && <p className="text-[12px] text-ink-muted">Edited</p>}
    </div>
  )
}

function ManualHint({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <p role="status" className="text-[13px] font-semibold text-chip-amber-ink">
      Couldn&apos;t copy automatically. The text is selected: press and hold it to copy.
    </p>
  )
}

function CopyRow({ s, label, onCopy, onShare, variant = "primary" }: { s: OutreachCardState; label: string; onCopy: () => void; onShare: () => void; variant?: "primary" | "secondary" }) {
  const shareable = canShare()
  return (
    <div className="flex gap-2">
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onCopy} disabled={s.copyBusy} className={`${variant === "primary" ? BUTTON_PRIMARY : BUTTON_SECONDARY} h-12 w-full`}>
          {s.copyBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {label}
        </button>
      </div>
      {shareable && (
        <button type="button" onClick={onShare} aria-label="Share message" className={`${BUTTON_SECONDARY} h-12 w-12 px-0`}>
          <Share2 className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function Head({ name, title, kind, date, overdue, as = "p" }: { name: string; title: string; kind: string; date: string | null; overdue: boolean; as?: "p" | "h1" }) {
  const Icon = KIND_ICONS[kind] ?? Info
  const Name = as
  return (
    <div className="flex items-center gap-3.5">
      <Avatar name={name} size={64} shape="square" />
      <div className="min-w-0 flex-1">
        <Name className="truncate text-[17px] font-extrabold leading-tight text-ink">{name || "Homeowner"}</Name>
        <p className="mt-1 flex items-center gap-1.5 text-[14px] font-bold text-danger-ink">
          <Icon className="h-4 w-4 flex-none" aria-hidden="true" />
          <span className="truncate">{title}</span>
        </p>
        {date && (
          <p className="mt-0.5 text-[13px] text-ink-muted">
            {overdue ? `Overdue · due ${dayLabel(date)}` : dayLabel(date)}
          </p>
        )}
      </div>
    </div>
  )
}

/** One message on the phone list: head (opens the detail), why now, the message, copy and Mark sent. */
function MobileMessageCard({ item, m }: { item: OutreachMonthItem; m: MessagesPageState }) {
  const ref = useRef<HTMLElement | null>(null)
  const seen = useSeen(ref)
  const s = useOutreachCard(item.item_id, { listedCheck: permitCheckKey(item), onChanged: m.refreshLists, enabled: seen })
  const edit = useDraftEdit(item.item_id, s.draftText)
  const toast = (text: string) => m.toasts.show({ text }, 3000)
  const copier = useMobileCopy(s, edit, toast)
  const card = s.card
  const first = clientFirstName(item.homeowner)
  const twoStep = !!card && isTwoStep(card) && !s.review
  const anniversary = !!card && s.anniversaryYear != null
  const needsDetail = !!card && (!!s.review || !!card.events || !!card.celebration || card.kind === "insurance")
  const href = m.itemHref(item.item_id)

  const markSent = () => {
    const meta = metaOf(s, item)
    if (meta) m.markSent(meta)
  }

  return (
    <article ref={ref} aria-label={`${item.homeowner || "Homeowner"}: ${item.title}`} className="flex flex-col gap-3 rounded-[20px] border border-surface-border bg-surface p-4">
      <Link
        href={href}
        scroll={false}
        onClick={() => (openedFromList = true)}
        className={`-m-1 rounded-[14px] p-1 ${FOCUS_RING}`}
      >
        <Head name={item.homeowner} title={item.title} kind={item.kind} date={item.outreach_on} overdue={isOverdue(item, m.today)} />
      </Link>
      <WhyNow reason={item.reason} tone="blue" />

      {!seen || s.isLoading ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-3 w-32 rounded" />
          <Skeleton className="h-24 w-full rounded-[14px]" />
        </div>
      ) : (
        <>
          <CardNotices s={s} />
          <DraftArea s={s} rows={4}>
            {() => (
              <SuggestedMessage
                edit={edit}
                textRef={copier.textRef}
                label={twoStep ? "Send first" : "Suggested message"}
                badge={twoStep ? <StepBadge n={1} tone="orange" /> : undefined}
              />
            )}
          </DraftArea>
          {anniversary && (
            <Link href={href} scroll={false} onClick={() => (openedFromList = true)} className={`flex items-center gap-3 rounded-[14px] border border-surface-border p-2.5 ${FOCUS_RING}`}>
              <AnniversaryImage s={s} className="h-12 w-16 flex-none" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">{s.annError ? "Anniversary card unavailable" : "Anniversary card ready"}</span>
                <span className="block text-[12px] text-ink-muted">Auto-generated · tap to preview</span>
              </span>
              <ChevronRight className="h-5 w-5 flex-none text-ink-muted" aria-hidden="true" />
            </Link>
          )}
          {twoStep && (
            <Link href={href} scroll={false} onClick={() => (openedFromList = true)} className={`flex items-center gap-3 rounded-[14px] border border-dashed border-control-border p-3 ${FOCUS_RING}`}>
              <StepBadge n={2} tone="gray" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">If {first} says yes</span>
                <span className="block text-[12px] text-ink-muted">Local contractor recommendations to send</span>
              </span>
              <ChevronRight className="h-5 w-5 flex-none text-ink-muted" aria-hidden="true" />
            </Link>
          )}
          {needsDetail && (
            <Link href={href} scroll={false} onClick={() => (openedFromList = true)} className={`inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-bold text-primary-strong ${FOCUS_RING}`}>
              Open for more options
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
          <ManualHint show={copier.manual} />
          {s.copyError && <p role="alert" className="text-[13px] text-chip-red-ink">{s.copyError}</p>}
          {s.draftText && card && !card.withdrawn && !s.isHeld && (
            <CopyRow s={s} label={copier.withCard ? "Copy message + card" : "Copy message"} onCopy={copier.copy} onShare={copier.share} />
          )}
          {s.sendable && (
            <button type="button" onClick={markSent} className={`${BUTTON_SECONDARY} h-12 w-full`}>
              <Check className="h-4 w-4" aria-hidden="true" />
              Mark sent
            </button>
          )}
        </>
      )}
    </article>
  )
}

function MobileCardSkeleton() {
  return (
    <div className="space-y-3 rounded-[20px] border border-surface-border bg-surface p-4" aria-busy="true">
      <div className="flex items-center gap-3.5">
        <Skeleton className="h-16 w-16 rounded-[14px]" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-1/2 rounded" />
          <Skeleton className="h-3.5 w-3/4 rounded" />
          <Skeleton className="h-3 w-1/3 rounded" />
        </div>
      </div>
      <Skeleton className="h-14 w-full rounded-[12px]" />
      <Skeleton className="h-24 w-full rounded-[14px]" />
      <Skeleton className="h-12 w-full rounded-[12px]" />
    </div>
  )
}

function GroupHeading({ children, red }: { children: ReactNode; red?: boolean }) {
  return <h3 className={`pt-2 text-[11px] font-extrabold uppercase tracking-[0.08em] ${red ? "text-danger-ink" : "text-ink-muted"}`}>{children}</h3>
}

function UpcomingCards({ m }: { m: MessagesPageState }) {
  const { groups } = m
  const total = groups.overdue.length + groups.thisWeek.length + groups.later.length
  if (total === 0) return <p className="py-10 text-center text-sm font-bold text-ink">Nothing due this month.</p>
  const section = (list: OutreachMonthItem[], label: string, red = false) =>
    list.length > 0 && (
      <section aria-label={`${label}, ${list.length}`} className="flex flex-col gap-3">
        <GroupHeading red={red}>
          {label} · {list.length}
        </GroupHeading>
        {list.map((item) => (
          <MobileMessageCard key={item.item_id} item={item} m={m} />
        ))}
      </section>
    )
  return (
    <>
      {section(groups.overdue, "Overdue", true)}
      {section(groups.thisWeek, "This week")}
      {section(groups.later, "Later this month")}
    </>
  )
}

function PeriodCard({ m }: { m: MessagesPageState }) {
  if (!m.month) return <Skeleton className="h-[84px] w-full rounded-[20px]" />
  const progress = monthProgress(m.month, m.pending.length, m.sent)
  return (
    <div className="space-y-2.5 rounded-[20px] border border-surface-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-bold text-ink">{monthRange(m.month)}</p>
        <p className="text-[13px] text-ink-muted">
          {progress.sent} of {progress.total} sent
        </p>
      </div>
      <ProgressBar value={progress.sent} max={progress.total} label={`${progress.sent} of ${progress.total} messages sent`} />
    </div>
  )
}

function MobileList({ m }: { m: MessagesPageState }) {
  let body: ReactNode
  if (m.view === "sent") {
    if (m.contactedReq.error && !m.contactedReq.data) body = <CardError onRetry={() => void m.contactedReq.refresh()} />
    else if (m.contactedReq.isLoading && m.sent.length === 0) body = <QueueSkeleton rows={5} />
    else if (m.sent.length === 0) body = <p className="py-10 text-center text-sm font-bold text-ink">Nothing sent yet.</p>
    else {
      body = (
        <ul className="space-y-1 rounded-[20px] border border-surface-border bg-surface p-2">
          {m.sent.map((item, i) => (
            <SentRow key={item.item_id ?? `removed-${i}`} item={item} href={item.item_id ? m.itemHref(item.item_id) : null} selected={false} />
          ))}
        </ul>
      )
    }
  } else if (m.monthReq.error && !m.monthReq.data) {
    body = <CardError onRetry={() => void m.monthReq.refresh()} />
  } else if (m.monthReq.isLoading && !m.monthReq.data) {
    body = (
      <>
        <MobileCardSkeleton />
        <MobileCardSkeleton />
      </>
    )
  } else if (m.view === "client") {
    body =
      m.clients.length === 0 ? (
        <p className="py-10 text-center text-sm font-bold text-ink">No scheduled messages this month.</p>
      ) : (
        <ul className="space-y-1 rounded-[20px] border border-surface-border bg-surface p-2">
          {m.clients.map((group) => (
            <li key={group.key}>
              <Link
                href={m.itemHref(group.items[0].item_id)}
                scroll={false}
                onClick={() => (openedFromList = true)}
                className={`flex min-h-16 items-center gap-3 rounded-[14px] px-3 py-2.5 hover:bg-control-hover ${FOCUS_RING}`}
              >
                <Avatar name={group.name} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-ink">{group.name}</span>
                  <span className="block text-[13px] text-ink-muted">
                    {group.items.length} scheduled · next {shortDay(group.next)}
                    {group.overdue > 0 && <span className="font-bold text-danger-ink"> · {group.overdue} overdue</span>}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 flex-none text-ink-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )
  } else {
    body = (
      <>
        <PeriodCard m={m} />
        <UpcomingCards m={m} />
      </>
    )
  }

  return (
    <div className="flex flex-col gap-3 px-4 pb-6 pt-4">
      <h2 className="text-[24px] font-extrabold leading-tight text-ink">Messages</h2>
      <ViewTabs view={m.view} hrefFor={m.viewHref} dueCount={null} panelId="messages-mobile-panel" fullWidth />
      <div id="messages-mobile-panel" role="tabpanel" aria-labelledby={`messages-tab-${m.view}`} className="flex flex-col gap-3">
        {body}
      </div>
      <ToastViewport toasts={m.toasts.toasts} dismiss={m.toasts.dismiss} bottomClass="bottom-[96px]" />
    </div>
  )
}

/** The detail screens' own top bar: back to the list, and "i of n" with previous/next. */
function DetailTopBar({ m, id }: { m: MessagesPageState; id: string }) {
  const router = useRouter()
  const index = m.viewOrder.indexOf(id)
  const prev = index > 0 ? m.viewOrder[index - 1] : null
  const next = index >= 0 ? m.viewOrder[index + 1] ?? null : null
  const back = () => {
    if (openedFromList) {
      openedFromList = false
      router.back()
    } else {
      router.replace(m.itemHref(null), { scroll: false })
    }
  }
  return (
    <div className="flex flex-none items-center gap-1 border-b border-header-border bg-surface px-2 py-2">
      <button type="button" onClick={back} className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-[15px] font-bold text-ink ${FOCUS_RING}`}>
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        Messages
      </button>
      {index >= 0 && (
        <div className="ml-auto flex items-center gap-1">
          <span className="px-1 text-[13px] text-ink-muted">
            {index + 1} of {m.viewOrder.length}
          </span>
          <button type="button" aria-label="Previous message" disabled={!prev} onClick={() => prev && m.select(prev)} className={`flex h-11 w-11 items-center justify-center rounded-lg text-ink disabled:opacity-30 ${FOCUS_RING}`}>
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button type="button" aria-label="Next message" disabled={!next} onClick={() => next && m.select(next)} className={`flex h-11 w-11 items-center justify-center rounded-lg text-ink disabled:opacity-30 ${FOCUS_RING}`}>
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}

function StepTwoMobile({ s, first, toast }: { s: OutreachCardState; first: string; toast: (text: string) => void }) {
  const [yes, setYes] = useState(false)
  const contractors = useContractors(s.itemId, s.markWithdrawn, s.showNotFound)
  const switchId = useId()
  const [manualText, setManualText] = useState<string | null>(null)
  return (
    <section aria-label="Step 2" className="space-y-3 rounded-[20px] border border-surface-border bg-surface p-4">
      <div className="flex items-center gap-2">
        <StepBadge n={2} tone="gray" />
        <p className="text-sm font-bold text-ink">Send only if {first} says yes</p>
      </div>
      <Switch
        id={switchId}
        checked={yes}
        onChange={(next) => {
          setYes(next)
          if (next) contractors.load()
        }}
        label={`${first} said yes`}
      />
      {yes && (
        <div className="space-y-3">
          <FieldLabel>Sample contractors</FieldLabel>
          <ContractorResults state={contractors} onCopied={() => toast("Contractors copied")} onManual={setManualText} copyClassName={`${BUTTON_PRIMARY} h-12 w-full`} />
          {manualText && (
            <textarea readOnly value={manualText} rows={5} aria-label="Contractors to copy" className="w-full rounded-[12px] border border-control-border bg-control p-3 text-[13px] text-ink" />
          )}
        </div>
      )}
    </section>
  )
}

function ContractorBoxMobile({ s, first, toast }: { s: OutreachCardState; first: string; toast: (text: string) => void }) {
  const contractors = useContractors(s.itemId, s.markWithdrawn, s.showNotFound)
  const [manualText, setManualText] = useState<string | null>(null)
  return (
    <section aria-label="Contractor recommendations" className="space-y-3 rounded-[20px] border border-dashed border-control-border p-4">
      <div>
        <p className="text-sm font-bold text-ink">Contractor recommendations</p>
        <p className="text-[13px] text-ink-muted">Share only if {first} asks for them.</p>
      </div>
      {!contractors.result && !contractors.loading && !contractors.error && (
        <button type="button" onClick={contractors.load} className={`${BUTTON_SECONDARY} h-11 w-full`}>
          Show contractor recommendations
        </button>
      )}
      <ContractorResults state={contractors} onCopied={() => toast("Contractors copied")} onManual={setManualText} copyClassName={`${BUTTON_SECONDARY} h-11 w-full`} />
      {manualText && <textarea readOnly value={manualText} rows={5} aria-label="Contractors to copy" className="w-full rounded-[12px] border border-control-border bg-control p-3 text-[13px] text-ink" />}
    </section>
  )
}

/** A pending message on its own screen: two-step, anniversary or plain, with Mark sent pinned below. */
function MobileDetail({ m, itemId }: { m: MessagesPageState; itemId: string }) {
  useHideMobileChrome(true)
  const item = m.pending.find((p) => p.item_id === itemId) ?? null
  const s = useOutreachCard(itemId, { listedCheck: item ? permitCheckKey(item) : undefined, onChanged: m.refreshLists })
  const edit = useDraftEdit(itemId, s.draftText)
  const toast = (text: string) => m.toasts.show({ text }, 3000)
  const copier = useMobileCopy(s, edit, toast)
  const card = s.card
  const first = clientFirstName(card?.homeowner ?? item?.homeowner)
  const twoStep = !!card && isTwoStep(card) && !s.review
  const anniversary = !!card && s.anniversaryYear != null && !card.withdrawn
  const canCopy = !!card && !card.withdrawn && !s.isHeld && !!s.draftText

  const markSent = () => {
    const meta = metaOf(s, item)
    if (!meta) return
    const next = m.markSent(meta, { onUndo: () => m.select(meta.item_id) })
    if (next) m.select(next)
    else m.select(null)
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-page">
      <DetailTopBar m={m} id={itemId} />
      <div className="mobile-scroll relative min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-4 px-4 pb-6 pt-4">
          {s.isLoading ? (
            <MobileCardSkeleton />
          ) : (
            <>
              <Head
                as="h1"
                name={card?.homeowner ?? item?.homeowner ?? ""}
                title={card?.title ?? item?.title ?? ""}
                kind={card?.kind ?? item?.kind ?? "other"}
                date={card?.outreach_on ?? item?.outreach_on ?? null}
                overdue={item ? isOverdue(item, m.today) : false}
              />
              <WhyNow reason={card?.reason ?? item?.reason} tone="blue" />
              <CardNotices s={s} />
              <CardExtras s={s} />
              <DraftArea s={s} rows={5}>
                {() =>
                  twoStep ? (
                    <section aria-label="Step 1" className="space-y-3 rounded-[20px] border border-surface-border bg-surface p-4">
                      <SuggestedMessage
                        edit={edit}
                        textRef={copier.textRef}
                        badge={<StepBadge n={1} tone="orange" />}
                        label={
                          <span className="flex items-center gap-2 normal-case tracking-normal">
                            <span className="text-sm font-bold text-ink">Send first</span>
                            {s.copied && <Chip tone="green">Copied</Chip>}
                          </span>
                        }
                      />
                      <ManualHint show={copier.manual} />
                      <CopyRow s={s} label={s.copied ? "Copy again" : "Copy"} onCopy={copier.copy} onShare={copier.share} variant="secondary" />
                    </section>
                  ) : (
                    <SuggestedMessage edit={edit} textRef={copier.textRef} />
                  )
                }
              </DraftArea>
              {twoStep && s.draftText && <StepTwoMobile s={s} first={first} toast={toast} />}
              {anniversary && (
                <section aria-label="Anniversary card" className="space-y-2">
                  <FieldLabel>Anniversary card — auto-generated</FieldLabel>
                  <AnniversaryImage s={s} className="h-[170px] w-full" />
                  {(!canCopyImages() || copier.imageFailed) && <DownloadCardButton s={s} className="h-11 w-full" />}
                </section>
              )}
              {anniversary && (
                <section aria-label="Add to calendar" className="space-y-2">
                  <FieldLabel>Add to calendar</FieldLabel>
                  <CalendarButtons s={s} className="h-11" />
                </section>
              )}
              {!twoStep && canCopy && (
                <>
                  <ManualHint show={copier.manual} />
                  <CopyRow s={s} label={copier.withCard ? "Copy message + card" : "Copy message"} onCopy={copier.copy} onShare={copier.share} />
                </>
              )}
              {s.copyError && <p role="alert" className="text-[13px] text-chip-red-ink">{s.copyError}</p>}
              {card && card.recommendations_available && !card.withdrawn && !twoStep && <ContractorBoxMobile s={s} first={first} toast={toast} />}
            </>
          )}
        </div>
      </div>
      {s.sendable && (
        <div className="flex flex-none gap-2 border-t border-header-border bg-surface px-4 pt-3" style={{ paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}>
          <button type="button" onClick={markSent} className={`${BUTTON_PRIMARY} h-12 w-full`}>
            <Check className="h-4 w-4" aria-hidden="true" />
            Mark sent
          </button>
        </div>
      )}
      <ToastViewport toasts={m.toasts.toasts} dismiss={m.toasts.dismiss} bottomClass={s.sendable ? "bottom-[100px]" : "bottom-6"} />
    </div>
  )
}

function MobileSentDetail({ m, item }: { m: MessagesPageState; item: OutreachContactedItem & { item_id: string } }) {
  useHideMobileChrome(true)
  return (
    <div className="flex h-full min-h-0 flex-col bg-page">
      <DetailTopBar m={m} id={item.item_id} />
      <div className="mobile-scroll relative min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-4">
        <SentDetail item={item} toast={(text) => m.toasts.show({ text }, 3000)} headingLevel="h1" />
      </div>
      <ToastViewport toasts={m.toasts.toasts} dismiss={m.toasts.dismiss} bottomClass="bottom-6" />
    </div>
  )
}

/** Phones (below 768px): the list, or one message's screen when the URL names it. */
export function MobileMessages({ m }: { m: MessagesPageState }) {
  const id = m.requestedId
  if (id) {
    const sentItem = m.view === "sent" ? m.sent.find((item) => item.item_id === id) : undefined
    if (sentItem) return <MobileSentDetail key={id} m={m} item={{ ...sentItem, item_id: id }} />
    return <MobileDetail key={id} m={m} itemId={id} />
  }
  return <MobileList m={m} />
}
