"use client"

import { useMemo, useRef, useState } from "react"
import { Copy, ThumbsUp } from "lucide-react"
import { BUTTON_SECONDARY, ButtonLink, Chip, Skeleton } from "@/components/dashboard/home/ui"
import { outreachAPI, systemsAPI, type OutreachCard, type OutreachContactedItem } from "@/lib/api"
import { systemLabel, typeChip } from "@/lib/dashboard-view"
import { ClipboardUnavailableError, copyText } from "@/lib/outreach-dates"
import { propertyMonth, shortDay, systemAgeTone, yearsLabel } from "@/lib/messages-view"
import { useSharedRequest } from "@/lib/shared-request"
import { Avatar, FOCUS_RING, FieldLabel } from "./parts"
import type { MessagesPageState } from "./use-messages"

export interface ClientInfo {
  propertyId: string
  homeowner: string
  address: string
}

/** Who the message is for: name, address, Open property, systems to watch and this month's numbers. */
export function ClientPanel({ m, client, inline = false }: { m: MessagesPageState; client: ClientInfo; inline?: boolean }) {
  const systems = useMemo(
    () => (m.systemsReq.data ?? []).find((p) => p.property_id === client.propertyId)?.flagged_systems ?? [],
    [m.systemsReq.data, client.propertyId],
  )
  const systemDetails = useSharedRequest(
    systems.length ? `messages:systems:${client.propertyId}` : null,
    () => systemsAPI.getSystems(client.propertyId),
    { maxAge: 60_000 },
  )
  const month = propertyMonth(m.pending, m.sent, client.propertyId, m.selectedId, m.month)
  const Heading = inline ? "h3" : "h2"
  return (
    <div className={`space-y-5 ${inline ? "mt-6 rounded-[20px] border border-surface-border p-5" : ""}`}>
      <div className="flex flex-col items-start gap-3">
        <Avatar name={client.homeowner} size={48} />
        <div className="min-w-0">
          <Heading className="text-[16px] font-extrabold text-ink">{client.homeowner || "Homeowner"}</Heading>
          <p className="mt-0.5 text-[13px] text-ink-muted">{client.address}</p>
        </div>
        <ButtonLink href={`/manage-properties?property=${encodeURIComponent(client.propertyId)}`} className="h-10 w-full">
          Open property
        </ButtonLink>
      </div>

      {m.systemsReq.isLoading && !m.systemsReq.data ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-3 w-32 rounded" />
          <Skeleton className="h-6 w-full rounded" />
        </div>
      ) : (
        systems.length > 0 && (
          <section aria-label="Systems to watch" className="space-y-2">
            <FieldLabel>Systems to watch</FieldLabel>
            <ul className="space-y-2">
              {systems.map((system) => {
                const tone = systemAgeTone(system)
                const detail = systemDetails.data?.find(item => item.system_id === system.system_id)
                const suffix = detail?.brand?.trim() || detail?.name?.trim() || system.name?.trim()
                const type = systemLabel(system.system_type)
                const label = suffix && suffix.toLowerCase() !== type.toLowerCase() ? `${type} · ${suffix}` : type
                return (
                  <li key={system.system_id} className="flex items-center justify-between gap-2 text-sm text-ink">
                    <span className="min-w-0 break-words" title={label}>{label}</span>
                    <span className="shrink-0" title={tone === "red" ? "Past its typical life" : "Near the end of its typical life"}>
                      <Chip tone={tone}>
                        {yearsLabel(system.current_age)}
                        <span className="sr-only">{tone === "red" ? ", past typical life" : ", near typical life"}</span>
                      </Chip>
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      )}

      <section aria-label="This month" className="space-y-2">
        <FieldLabel>This month</FieldLabel>
        <dl className="space-y-1.5 text-sm">
          <Row label="Scheduled updates" value={String(month.scheduled)} />
          <Row label="Next after this" value={month.nextAfter ? shortDay(month.nextAfter) : "None"} />
          <Row label="Contacted" value={month.contactedOn ? shortDay(month.contactedOn) : "Not yet"} />
        </dl>
      </section>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-bold text-ink">{value}</dd>
    </div>
  )
}

/** A sent message's card: a database read, shared so the list and the panel load it once. */
export function useSentCard(itemId: string | null) {
  return useSharedRequest<OutreachCard>(itemId ? `outreach:card:${itemId}` : null, () => outreachAPI.getCard(itemId ?? ""), { maxAge: 60_000 })
}

/** Sent: the text as sent (read-only), Copy again and the helpful feedback (kept on this page). */
export function SentDetail({
  item,
  toast,
  headingLevel = "h2",
}: {
  item: OutreachContactedItem & { item_id: string }
  toast: (text: string) => void
  headingLevel?: "h1" | "h2"
}) {
  const req = useSentCard(item.item_id)
  const [helpful, setHelpful] = useState(false)
  const [manual, setManual] = useState(false)
  const textRef = useRef<HTMLTextAreaElement | null>(null)
  const type = typeChip(item.kind, null)
  const text = req.data?.draft.text ?? null
  const Heading = headingLevel

  const copyAgain = () => {
    if (!text) return
    setManual(false)
    copyText(text)
      .then(() => toast("Message copied"))
      .catch((err: unknown) => {
        if (!(err instanceof ClipboardUnavailableError)) return
        setManual(true)
        textRef.current?.focus()
        textRef.current?.select()
      })
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Chip tone="green">Sent {shortDay(item.contacted_on)}</Chip>
          <Chip tone={type.tone}>{type.label}</Chip>
        </div>
        <Heading className="text-[22px] font-extrabold leading-[1.25] text-ink">{item.title}</Heading>
        <p className="text-sm text-ink-muted">
          To {item.homeowner || "the homeowner"} · {item.address}
        </p>
      </div>
      {req.isLoading ? (
        <Skeleton className="h-48 w-full rounded-[14px]" />
      ) : req.error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl bg-chip-red px-4 py-3 text-sm text-chip-red-ink">
          <span className="font-semibold">Couldn&apos;t load this.</span>
          <button type="button" onClick={() => void req.refresh().catch(() => {})} className={`min-h-8 font-bold underline ${FOCUS_RING}`}>
            Retry
          </button>
        </div>
      ) : text ? (
        <div className="space-y-2">
          <FieldLabel htmlFor={`sent-${item.item_id}`}>Message sent to {item.homeowner || "the homeowner"}</FieldLabel>
          <textarea
            id={`sent-${item.item_id}`}
            ref={textRef}
            readOnly
            rows={8}
            value={text}
            className="block w-full resize-y rounded-[14px] border border-surface-border bg-note px-4 py-3 text-[15px] leading-[1.6] text-ink outline-none focus:ring-2 focus:ring-primary/30"
          />
          {manual && (
            <p role="status" className="text-[13px] font-semibold text-chip-amber-ink">
              Couldn&apos;t copy automatically. The text is selected: press Ctrl/Cmd+C.
            </p>
          )}
        </div>
      ) : (
        <p className="rounded-[14px] bg-note px-4 py-3 text-sm text-ink-muted">The text of this message isn&apos;t available.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {text && (
          <button type="button" onClick={copyAgain} className={`${BUTTON_SECONDARY} h-11`}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copy again
          </button>
        )}
        <span className="text-sm text-ink-muted">Was this helpful?</span>
        <button
          type="button"
          aria-label="Helpful"
          aria-pressed={helpful}
          title={helpful ? "Marked helpful" : "Mark as helpful"}
          onClick={() => setHelpful((v) => !v)}
          className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${FOCUS_RING} ${
            helpful ? "border-success bg-chip-green text-chip-green-ink" : "border-control-border bg-control text-ink-muted hover:text-ink"
          }`}
        >
          <ThumbsUp className="h-4 w-4" aria-hidden="true" fill={helpful ? "currentColor" : "none"} />
        </button>
      </div>
    </div>
  )
}
