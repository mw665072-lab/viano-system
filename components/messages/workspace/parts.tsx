"use client"

import Link from "next/link"
import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { Check, Globe, Loader2, Phone, Star, X } from "lucide-react"
import { FOCUS_RING, Skeleton } from "@/components/dashboard/home/ui"
import {
  ApiError,
  getFriendlyErrorMessage,
  getOutreachErrorCode,
  onAuthCleared,
  outreachAPI,
  type ContractorReferral,
  type OutreachRecommendations,
} from "@/lib/api"
import { ClipboardUnavailableError, copyText } from "@/lib/outreach-dates"
import { MESSAGE_VIEWS, initials, type MessagesView } from "@/lib/messages-view"
import type { DraftEdit } from "../use-outreach-card"

export { FOCUS_RING }

// ---- Media ----

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener("change", onChange)
      return () => list.removeEventListener("change", onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

// ---- Avatar ----

/** Initials on a gray square or circle: the API has no client photos. */
export function Avatar({ name, size, shape = "circle" }: { name: string | null | undefined; size: 40 | 48 | 64; shape?: "circle" | "square" }) {
  const box = size === 64 ? "h-16 w-16 text-[20px]" : size === 48 ? "h-12 w-12 text-[16px]" : "h-10 w-10 text-[13px]"
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center bg-chip-gray font-extrabold text-chip-gray-ink ${box} ${shape === "circle" ? "rounded-full" : "rounded-[14px]"}`}
    >
      {initials(name)}
    </span>
  )
}

// ---- The three views ----

export function ViewTabs({
  view,
  hrefFor,
  dueCount,
  panelId,
  fullWidth = false,
}: {
  view: MessagesView
  hrefFor: (view: MessagesView) => string
  dueCount: number | null
  panelId: string
  fullWidth?: boolean
}) {
  return (
    <div
      role="tablist"
      aria-label="Messages view"
      className={`${fullWidth ? "grid w-full grid-cols-3" : "inline-flex"} gap-1 rounded-[12px] bg-track p-1`}
    >
      {MESSAGE_VIEWS.map((tab) => {
        const selected = tab.id === view
        return (
          <Link
            key={tab.id}
            href={hrefFor(tab.id)}
            replace
            scroll={false}
            role="tab"
            id={`messages-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={panelId}
            className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[9px] px-3 text-sm font-bold transition-colors ${
              fullWidth ? "h-10" : "h-9"
            } ${selected ? "bg-segment text-ink shadow-[0_1px_2px_rgba(16,24,40,0.08)]" : "text-ink-muted hover:text-ink"} ${FOCUS_RING}`}
          >
            {tab.label}
            {tab.id === "upcoming" && dueCount != null && dueCount > 0 && (
              <span className="inline-flex h-5 items-center rounded-full bg-chip-amber px-2 text-[11px] font-bold text-chip-amber-ink">
                {dueCount} due
              </span>
            )}
          </Link>
        )
      })}
    </div>
  )
}

// ---- Switch ----

export function Switch({ checked, onChange, label, id }: { checked: boolean; onChange: (next: boolean) => void; label: string; id: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span id={`${id}-label`} className="text-sm font-bold text-ink">
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        onClick={() => onChange(!checked)}
        className={`relative h-[30px] w-[52px] flex-none rounded-full transition-colors ${checked ? "bg-success" : "bg-control-border"} ${FOCUS_RING}`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow transition-[left] ${checked ? "left-[25px]" : "left-[3px]"}`}
        />
      </button>
    </div>
  )
}

// ---- Toasts ----

export interface Toast {
  id: number
  text: string
  action?: { label: string; run: () => void }
  tone?: "default" | "error"
}

/** A small toast queue: each toast closes itself after `duration` ms (5 s by default). */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
    setToasts((list) => list.filter((t) => t.id !== id))
  }, [])

  const show = useCallback((toast: Omit<Toast, "id">, duration = 5000) => {
    const id = nextId.current++
    setToasts((list) => [...list.slice(-2), { ...toast, id }])
    timers.current.set(id, setTimeout(() => dismiss(id), duration))
    return id
  }, [dismiss])

  useEffect(() => {
    const map = timers.current
    return () => map.forEach((timer) => clearTimeout(timer))
  }, [])

  return { toasts, show, dismiss }
}

export function ToastViewport({ toasts, dismiss, bottomClass }: { toasts: Toast[]; dismiss: (id: number) => void; bottomClass: string }) {
  return (
    <div aria-live="polite" className={`pointer-events-none fixed inset-x-0 z-[90] flex flex-col items-center gap-2 px-4 ${bottomClass}`}>
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex min-h-12 w-full max-w-[420px] items-center gap-3 rounded-[14px] px-4 py-2 text-sm font-bold shadow-lg ${
            toast.tone === "error" ? "bg-chip-red text-chip-red-ink" : "bg-ink text-page"
          }`}
        >
          <span className="min-w-0 flex-1">{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.run()
                dismiss(toast.id)
              }}
              className={`min-h-9 rounded-md px-2 font-extrabold text-primary underline-offset-2 hover:underline ${FOCUS_RING}`}
            >
              {toast.action.label}
            </button>
          )}
          <button type="button" aria-label="Dismiss" onClick={() => dismiss(toast.id)} className={`flex h-9 w-9 flex-none items-center justify-center rounded-md opacity-70 hover:opacity-100 ${FOCUS_RING}`}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )
}

// ---- Draft edits, kept for the session ----

const edits = new Map<string, DraftEdit>()
onAuthCleared(() => edits.clear())

/**
 * The Realtor's edit of one draft, kept in memory while they move between messages (there's no
 * endpoint to save edits). `stale`: the server's draft changed after the edit was made.
 */
export function useDraftEdit(itemId: string, draftText: string | null) {
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  const edit = edits.get(itemId) ?? null
  const value = edit ? edit.text : draftText ?? ""
  const stale = !!edit && draftText != null && edit.base !== draftText

  const setValue = (text: string) => {
    if (draftText == null) return
    const base = edit?.base ?? draftText
    if (text === base) edits.delete(itemId)
    else edits.set(itemId, { base, text })
    rerender()
  }
  const discard = () => {
    edits.delete(itemId)
    rerender()
  }
  /** Keep the edit against the server's new draft. */
  const keep = () => {
    if (edit && draftText != null) edits.set(itemId, { base: draftText, text: edit.text })
    rerender()
  }
  return { value, setValue, edit, stale, discard, keep }
}

// ---- Contractors (a paid lookup: on an explicit tap only, never stored) ----

export function useContractors(itemId: string, onWithdrawn: () => void, onNotFound: (err: unknown) => void) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<OutreachRecommendations | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const load = useCallback(() => {
    if (loading || result) return
    setLoading(true)
    setError(null)
    outreachAPI
      .getRecommendations(itemId)
      .then((res) => alive.current && setResult(res))
      .catch((err: unknown) => {
        if (!alive.current) return
        if (getOutreachErrorCode(err) === "withdrawn") return onWithdrawn()
        if (err instanceof ApiError && err.status === 404) return onNotFound(err)
        console.error("Recommendations fetch error:", err)
        setError(getFriendlyErrorMessage(err, "We couldn't load contractors. Please try again."))
      })
      .finally(() => alive.current && setLoading(false))
  }, [itemId, loading, result, onWithdrawn, onNotFound])

  return { loading, error, result, load }
}

export function ContractorRows({ contractors }: { contractors: ContractorReferral[] }) {
  return (
    <ul className="divide-y divide-surface-border overflow-hidden rounded-[14px] border border-surface-border">
      {contractors.map((c, i) => (
        <li key={`${c.name}-${i}`} className="flex items-center gap-3 bg-surface px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-ink">{c.name}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-ink-body">
              {c.rating != null && (
                <span className="inline-flex items-center gap-0.5">
                  <Star className="h-3.5 w-3.5 fill-current text-chip-amber-ink" aria-hidden="true" />
                  {c.rating}
                  <span className="sr-only"> stars</span>
                </span>
              )}
              {c.rating != null && c.phone && <span aria-hidden="true">·</span>}
              {c.phone && <span>{c.phone}</span>}
            </p>
            {c.website && (
              <a href={c.website} target="_blank" rel="noopener noreferrer" className={`mt-0.5 inline-flex max-w-full items-center gap-1 truncate rounded-sm text-[12px] text-ink-muted hover:underline ${FOCUS_RING}`}>
                <Globe className="h-3 w-3 flex-none" aria-hidden="true" />
                <span className="truncate">{c.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span>
              </a>
            )}
          </div>
          {c.phone && (
            <a
              href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}
              aria-label={`Call ${c.name}`}
              className={`flex h-11 w-11 flex-none items-center justify-center rounded-full bg-chip-green text-chip-green-ink hover:opacity-90 ${FOCUS_RING}`}
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Loading, error, nothing found, or the list with "Copy contractors". */
export function ContractorResults({
  state,
  onCopied,
  onManual,
  copyClassName,
}: {
  state: ReturnType<typeof useContractors>
  onCopied: () => void
  onManual: (text: string) => void
  copyClassName: string
}) {
  const [copied, setCopied] = useState(false)
  const { loading, error, result, load } = state
  if (loading) {
    return (
      <div className="space-y-2" aria-busy="true">
        <p role="status" className="flex items-center gap-2 text-[13px] text-ink-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Finding contractors near the property…
        </p>
        <Skeleton className="h-16 w-full rounded-[14px]" />
        <Skeleton className="h-16 w-full rounded-[14px]" />
      </div>
    )
  }
  if (error) {
    return (
      <p role="alert" className="flex flex-wrap items-center gap-2 text-[13px] text-chip-red-ink">
        {error}
        <button type="button" onClick={load} className={`min-h-9 rounded-md font-bold underline ${FOCUS_RING}`}>
          Retry
        </button>
      </p>
    )
  }
  if (!result) return null
  if (!result.available) return <p className="text-[13px] text-ink-muted">No contractor recommendations apply to this message.</p>
  if (result.contractors.length === 0) return <p className="text-[13px] text-ink-muted">No highly rated contractors found nearby.</p>
  const copy = () => {
    const text = result.copy_text
    if (!text) return
    copyText(text)
      .then(() => {
        setCopied(true)
        onCopied()
      })
      .catch((err: unknown) => {
        if (err instanceof ClipboardUnavailableError) onManual(text)
      })
  }
  return (
    <div className="space-y-3">
      <ContractorRows contractors={result.contractors} />
      {result.copy_text && (
        <button type="button" onClick={copy} className={copyClassName}>
          {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
          {copied ? "Contractors copied" : "Copy contractors"}
        </button>
      )}
    </div>
  )
}

// ---- Small labels ----

export function StepBadge({ n, tone }: { n: 1 | 2; tone: "orange" | "gray" }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-[12px] font-extrabold ${
        tone === "orange" ? "bg-primary text-white" : "bg-chip-gray text-chip-gray-ink"
      }`}
    >
      {n}
    </span>
  )
}

export function FieldLabel({ children, htmlFor, id }: { children: ReactNode; htmlFor?: string; id?: string }) {
  const className = "block text-[12px] font-bold uppercase tracking-[0.08em] text-ink-muted"
  return htmlFor ? (
    <label htmlFor={htmlFor} id={id} className={className}>
      {children}
    </label>
  ) : (
    <p id={id} className={className}>
      {children}
    </p>
  )
}

// ---- Downloads and calendar ----

export function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Save an image; when the server doesn't allow reading it here, open it in a new tab instead. */
export function downloadImage(url: string, filename: string) {
  fetch(url, { mode: "cors" })
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
    .then((blob) => {
      const objectUrl = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = objectUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    })
    .catch(() => window.open(url, "_blank", "noopener,noreferrer"))
}

/** Whether this browser can put an image on the clipboard. */
export function canCopyImages(): boolean {
  if (typeof navigator === "undefined" || typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) return false
  return typeof ClipboardItem.supports !== "function" || ClipboardItem.supports("image/png")
}

export function canShare(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function"
}
