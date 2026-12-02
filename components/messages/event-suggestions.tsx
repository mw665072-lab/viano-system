"use client"

import { useState } from "react"
import { getFriendlyErrorMessage } from "@/lib/api"
import { localEventsAPI, type EventDiscovery } from "@/lib/local-events"

export function EventSuggestions({ itemId, initial, onChanged }: {
  itemId: string; initial: EventDiscovery; onChanged: () => void
}) {
  const [data, setData] = useState(initial)
  const [radius, setRadius] = useState(initial.radius_miles ?? 25)
  const [reviewed, setReviewed] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(action: () => Promise<EventDiscovery>) {
    setBusy(true); setError(null)
    try { setData(await action()); setReviewed([]); onChanged() }
    catch (err) { setError(getFriendlyErrorMessage(err)) }
    finally { setBusy(false) }
  }
  if (data.status === "contacted") return null
  const disabled = busy || data.status === "disabled" || data.status === "too_early" || data.status === "unavailable"
  return <section className="space-y-3 rounded-lg border p-4" aria-label="Local event suggestions" aria-busy={busy}>
    <h3 className="font-semibold">Suggest an event for this reconnect</h3>
    <p className="text-sm text-muted-foreground">Planned reconnect: {data.scheduled_on}. A suggestion updates this draft; it does not send a message or add another contact.</p>
    {data.status === "too_early" && <p className="text-sm">Event search opens on {data.available_on}, 14 days before the reconnect.</p>}
    {data.status === "disabled" && <p className="text-sm">Event discovery is currently disabled.</p>}
    {data.status === "unavailable" && <p className="text-sm">Schedule this check-in before searching for events.</p>}
    {data.status === "stale" && <p className="text-sm">These suggestions expired or the client, schedule or access changed. Search and review again, or use the normal check-in.</p>}
    <div className="flex flex-wrap items-center gap-2">
      <label className="text-sm">Event distance <select aria-label="Event distance" className="rounded border p-2" value={radius} disabled={disabled} onChange={e => setRadius(Number(e.target.value))}>
        {[10, 25, 50].map(n => <option key={n} value={n}>{n} miles</option>)}
      </select></label>
      <button type="button" className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={disabled} onClick={() => void run(() => localEventsAPI.search(itemId, radius))}>{busy ? "Updating events…" : "Find matching events"}</button>
    </div>
    <p className="text-xs text-muted-foreground">Event dates: {data.start_date} to {data.end_date}. Distances are straight-line estimates. Check the linked source before using an event. Searches may take a few minutes.</p>
    {Object.values(data.providers ?? {}).some(v => v !== "ok") && <p className="text-sm">Some sources or locations could not be checked. Results may be incomplete.</p>}
    {data.status === "ready" && data.candidates.length === 0 && <p className="text-sm">No matching nearby events found. Your normal check-in is still available.</p>}
    {data.candidates.map(event => <article key={event.candidate_id} className="space-y-2 rounded border p-3">
      <h4 className="font-medium">{event.name}</h4>
      <p className="text-sm">{event.date}{event.time ? ` at ${event.time} (venue local time)` : ""} · {event.venue} · {event.distance_miles} miles</p>
      <p className="text-xs">{event.address}</p>
      <p className="text-xs">Interests: {event.matched_interests.map(i => i.split(".").at(-1)?.replaceAll("_", " ")).join(", ")}</p>
      <a className="text-sm underline" href={event.url} target="_blank" rel="noopener noreferrer">Review source ({event.source === "ticketmaster" ? "Ticketmaster" : "web search"})</a>
      {data.selected?.candidate_id === event.candidate_id ? <p className="text-sm font-medium">Selected for this draft</p> : <>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" disabled={busy} checked={reviewed.includes(event.candidate_id)} onChange={e => setReviewed(old => e.target.checked ? [...old, event.candidate_id] : old.filter(id => id !== event.candidate_id))} />I checked the source, date, venue and relevance for this client.</label>
        <button type="button" className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={busy || !data.search_id || !reviewed.includes(event.candidate_id)} onClick={() => void run(() => localEventsAPI.select(itemId, data.search_id!, event.candidate_id, true))}>Use this event</button>
      </>}
    </article>)}
    {data.has_selection && data.search_id && <button type="button" className="text-sm underline" disabled={busy} onClick={() => void run(() => localEventsAPI.select(itemId, data.search_id!, null, false))}>Use normal check-in</button>}
    {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
  </section>
}
