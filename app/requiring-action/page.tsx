"use client"

import { Suspense, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Info, X } from "lucide-react"
import { propertyAPI } from "@/lib/api"
import { errorMessage, useRequiringAction, useUpcomingTouchpoints } from "@/lib/dashboard-data"
import { getSystemTone, sortedSystems, systemLabels, systemName } from "@/lib/home-systems"
import { formatSystemType } from "@/lib/system-status"
import { SystemIcon } from "@/components/manage-properties/detail/system-icon"
import "./attention.css"

const PAGE_SIZE = 5
const category = (type: string) => type === "hvac" || type === "ac" ? "hvac" : type === "water_heater" ? "water_heater" : "other"
const labels: Record<string, string> = { hvac: "HVAC", water_heater: "Water heater", other: "Other" }

export default function RequiringActionPage() {
  return <Suspense fallback={<Loading />}><Attention /></Suspense>
}
function Loading() {
  return <div className="attention-loading" role="status" aria-label="Loading properties">{Array.from({length:3}, (_, i) => <div className="attention-card animate-pulse" key={i}><div className="attention-placeholder" />{[0,1].map(row => <div className="attention-placeholder" key={row} />)}</div>)}</div>
}
function Attention() {
  const request = useRequiringAction()
  const scheduled = useUpcomingTouchpoints(180)
  const router = useRouter(), params = useSearchParams()
  const type = ["hvac", "water_heater", "other"].includes(params.get("type") ?? "") ? params.get("type")! : "all"
  const sort = ["systems", "client"].includes(params.get("sort") ?? "") ? params.get("sort")! : "urgent"
  const shown = Math.max(PAGE_SIZE, Math.min(10000, Number(params.get("shown")) || PAGE_SIZE))
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [pending, setPending] = useState<string[]>([])
  const [failure, setFailure] = useState<string | null>(null)
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  function update(values: Record<string,string>) {
    const next = new URLSearchParams(params.toString())
    Object.entries(values).forEach(([key,value]) => next.set(key,value))
    router.push(`/requiring-action?${next}`, {scroll:false})
  }
  function dismiss(id: string) {
    if (timers.current.has(id)) return
    setHidden(prev => new Set(prev).add(id))
    setPending(prev => [...prev,id])
    const timer = setTimeout(async () => {
      timers.current.delete(id)
      setPending(prev => prev.filter(value => value !== id))
      try {
        await propertyAPI.dismissSystem(id)
        request.mutate((prev = []) => prev.map(property => ({...property, flagged_systems:property.flagged_systems.filter(system => system.system_id !== id)})).filter(property => property.flagged_systems.length))
      } catch (error) {
        setHidden(prev => { const next = new Set(prev); next.delete(id); return next })
        setFailure(`Couldn't dismiss alert. ${errorMessage(error)}`)
      }
    }, 5000)
    // The commit survives route navigation; leaving the page never silently cancels a dismissal.
    timers.current.set(id,timer)
  }
  function undo(id: string) {
    clearTimeout(timers.current.get(id)); timers.current.delete(id)
    setPending(prev => prev.filter(value => value !== id))
    setHidden(prev => {const next = new Set(prev); next.delete(id); return next})
  }
  const all = (request.data ?? []).map(property => ({...property, flagged_systems:property.flagged_systems.filter(system => !hidden.has(system.system_id))})).filter(property => property.flagged_systems.length)
  const types = new Set<string>(all.flatMap(property => property.flagged_systems.map(system => category(system.system_type))))
  const count = all.reduce((n,p) => n+p.flagged_systems.length,0)
  const groups = all.map(property => ({...property,flagged_systems:sortedSystems(property.flagged_systems.filter(system => type === "all" || category(system.system_type) === type))})).filter(property => property.flagged_systems.length)
  const urgent = (p: typeof groups[number]) => p.flagged_systems.filter(s => getSystemTone(s) === "red").length
  const oldest = (p: typeof groups[number]) => Math.max(...p.flagged_systems.map(s => s.current_age ?? -1))
  groups.sort((a,b) => (sort === "client" ? (a.client_name ?? "").localeCompare(b.client_name ?? "") : sort === "systems" ? b.flagged_systems.length-a.flagged_systems.length : urgent(b)-urgent(a)) || oldest(b)-oldest(a) || a.property_id.localeCompare(b.property_id))
  const more = Math.min(PAGE_SIZE,Math.max(0,groups.length-shown))
  return <div className="attention-page">
    <div className="attention-toolbar"><div className="attention-filters" aria-label="Filter systems">{["all", ...["hvac","water_heater","other"].filter(value => types.has(value) || value === type)].map(value => <button key={value} aria-pressed={type === value} onClick={() => update({type:value,shown:String(PAGE_SIZE)})}>{value === "all" ? <><span className="attention-desktop">All systems</span><span className="attention-mobile">All</span> · {count}</> : labels[value]}</button>)}</div><div className="attention-sort"><span>Grouped by property</span><label>Sort: <select aria-label="Sort properties" value={sort} onChange={event => update({sort:event.target.value})}><option value="urgent">Most urgent</option><option value="systems">Most systems</option><option value="client">Client A–Z</option></select></label></div></div>
    <div className="attention-info"><Info size={20} aria-hidden /><p className="attention-desktop">These systems are past their typical lifespan. One message per property covers every system listed under it.</p><p className="attention-mobile">Grouped by property — one message covers every system listed.</p></div>
    {failure && <div role="alert" className="attention-error">{failure}<button onClick={() => setFailure(null)}>Close</button></div>}
    {request.isLoading ? <Loading /> : request.error ? <div role="alert" className="attention-card attention-empty"><p>{errorMessage(request.error)}</p><button className="attention-button" onClick={() => void request.refresh().catch(() => {})}>Retry</button></div> : !groups.length ? <div className="attention-card attention-empty"><h2>{count ? "No systems match this filter." : "Nothing needs attention right now."}</h2><p>{count ? "Choose another system type to see more properties." : "We'll flag systems here as they reach the end of their typical life."}</p><Link className="attention-button" href="/dashboard">Back to dashboard</Link></div> : <div className="attention-list">{groups.slice(0,shown).map(property => {
      const message = scheduled.data?.touchpoints.filter(item => item.property_id === property.property_id).sort((a,b) => a.scheduled_for.localeCompare(b.scheduled_for))[0]
      const date = message && !Number.isNaN(Date.parse(message.scheduled_for)) ? new Date(message.scheduled_for).toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"}) : null
      const messageHref = message ? `/messages?month=${message.scheduled_for.slice(0,7)}&id=${encodeURIComponent(message.message_id)}&client=${encodeURIComponent(property.property_id)}` : `/messages?view=client&client=${encodeURIComponent(property.property_id)}&property=${encodeURIComponent(property.property_id)}`
      const actions = <><Link className="attention-button" href={`/properties?id=${encodeURIComponent(property.property_id)}`}>View property</Link><Link className={`attention-button ${message ? "" : "attention-primary"}`} href={messageHref}>{message ? <><span className="attention-desktop">Open scheduled message</span><span className="attention-mobile">Scheduled{date ? ` ${date}` : " message"}</span></> : "Message client"}</Link></>
      return <section className="attention-card" key={property.property_id} aria-labelledby={`property-${property.property_id}`}>
        <div className="attention-head"><div className="attention-avatar" aria-hidden>{property.client_name?.split(/\s+/).filter(Boolean).map(word => word[0]).slice(0,2).join("")}</div><div className="attention-address"><h2 id={`property-${property.property_id}`}>{property.address || property.property_name}</h2><p>{[property.client_name,property.location].filter(Boolean).join(" · ")}</p><div className="attention-badges"><span>{property.flagged_systems.length} {property.flagged_systems.length === 1 ? "system" : "systems"}</span>{message && <span className="attention-scheduled">Message scheduled{date ? ` ${date}` : ""}</span>}</div></div><div className="attention-actions attention-desktop">{actions}</div></div>
        <div>{property.flagged_systems.map(system => {const tone = getSystemTone(system), name = systemName(system); return <div className="attention-row" key={system.system_id}><span className="attention-type"><SystemIcon system={system} />{formatSystemType(system.system_type)}</span><h3>{name}</h3><p className={`attention-status attention-${tone}`}>{tone === "red" ? `${systemLabels.red} · replace now` : tone === "amber" ? "Nearing end of life" : systemLabels[tone]}</p><button className="attention-dismiss" aria-label={`Dismiss ${name} alert`} onClick={() => dismiss(system.system_id)}><X size={16} aria-hidden /></button></div>})}</div><div className="attention-footer attention-mobile">{actions}</div>
      </section>
    })}</div>}
    {more > 0 && <button className="attention-button attention-more" onClick={() => update({shown:String(shown+PAGE_SIZE)})}>Show {more} more<span className="attention-mobile"> properties</span></button>}
    <div className="attention-toasts" aria-live="polite" aria-relevant="additions removals">{pending.map(id => <div className="attention-toast" key={id}><span>Alert dismissed</span><button onClick={() => undo(id)}>Undo</button></div>)}</div>
  </div>
}
