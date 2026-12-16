"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Search, X } from "lucide-react"
import type { PropertyResponse } from "@/lib/api"
import { fetchUserProperties } from "@/lib/dashboard-data"
import { Skeleton } from "@/components/ui/skeleton"

const MAX_RESULTS = 25

function matches(property: PropertyResponse, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [property.client_name, property.address, property.property_name, property.location]
    .some(value => value?.toLowerCase().includes(q))
}

type Choice = { id: string; name: string; address: string }
type Picker = {
  choices: Choice[] | undefined
  error: boolean
  retry: () => void
  onSelect: (id: string) => void
}

/** Search linked client choices for a picker, or open a home from the phone's property search. */
export function ClientSearch({ open, onClose, picker }: { open: boolean; onClose: () => void; picker?: Picker }) {
  const [query, setQuery] = useState("")
  const [properties, setProperties] = useState<PropertyResponse[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const usePropertyList = !picker
  useEffect(() => {
    if (!open || !usePropertyList) return
    let active = true
    fetchUserProperties().then(
      list => { if (active) { setProperties(list); setFailed(false) } },
      () => { if (active) setFailed(true) },
    )
    return () => { active = false }
  }, [open, attempt, usePropertyList])

  // Focus the field on open, close on Escape, and give focus back to the search button on close.
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    inputRef.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose() }
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("keydown", onKey)
      opener?.focus?.()
    }
  }, [open, onClose])

  const results = useMemo(
    () => (properties ?? []).filter(property => !property.is_draft && property.status !== "transferred" && matches(property, query)).slice(0, MAX_RESULTS),
    [properties, query],
  )

  const choices = picker?.choices?.filter(choice => `${choice.name} ${choice.address}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, MAX_RESULTS)
  const loadFailed = picker ? picker.error : failed
  const loading = picker ? picker.choices === undefined : properties === null
  const count = picker ? choices?.length : results.length

  if (!open || typeof document === "undefined") return null

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Search clients" className={`fixed inset-0 z-[60] flex flex-col bg-surface font-manrope text-ink ${picker ? "md:inset-auto md:left-1/2 md:top-1/2 md:h-[min(70dvh,560px)] md:w-[min(520px,90vw)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[20px] md:border md:border-surface-border md:shadow-[0_0_0_100vmax_#0008]" : ""}`}>
      <div className="flex flex-none items-center gap-2 border-b border-surface-border px-4 py-3">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search clients"
            aria-label="Search clients"
            className="h-11 w-full rounded-[12px] border border-control-border bg-control pl-9 pr-3 text-base text-ink placeholder:text-ink-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="flex h-11 w-11 flex-none items-center justify-center rounded-full text-ink hover:bg-control-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="mobile-scroll min-h-0 flex-1 overflow-y-auto">
        {loadFailed ? (
          <p role="alert" className="p-4 text-sm text-chip-red-ink">
            Couldn&apos;t load your clients.{" "}
            <button type="button" onClick={picker ? picker.retry : () => setAttempt(n => n + 1)} className="min-h-11 font-bold underline underline-offset-2">Retry</button>
          </p>
        ) : loading ? (
          <div aria-busy="true" className="space-y-4 p-4">
            <span role="status" className="sr-only">Loading clients</span>
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="space-y-1.5"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-3/4" /></div>
            ))}
          </div>
        ) : count === 0 ? (
          <p role="status" className="p-4 text-sm text-ink-muted">{query.trim() ? `No clients match “${query.trim()}”.` : "No clients yet."}</p>
        ) : (
          <ul aria-label="Clients" className="divide-y divide-surface-border">
            {picker ? choices?.map(choice => (
              <li key={choice.id}>
                <button type="button" onClick={() => { picker.onSelect(choice.id); onClose() }} className="block min-h-11 w-full px-4 py-3 text-left hover:bg-control-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                  <span className="block truncate text-[15px] font-bold">{choice.name}</span>
                  {choice.address && <span className="block truncate text-[13px] text-ink-muted">{choice.address}</span>}
                </button>
              </li>
            )) : results.map(property => (
              <li key={property.property_id}>
                <Link
                  href={`/manage-properties?property=${encodeURIComponent(property.property_id)}`}
                  onClick={onClose}
                  className="block min-h-11 px-4 py-3 hover:bg-control-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                >
                  <span className="block truncate text-[15px] font-bold">{property.client_name || property.property_name}</span>
                  <span className="block truncate text-[13px] text-ink-muted">{[property.address, property.location].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>,
    document.body,
  )
}
