"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowDown, ArrowUp, LockKeyhole, MessageSquare } from "lucide-react"
import { isAccessDenied, shouldRequestPaidData, useCapabilities, useFeatureAccess } from "@/components/billing/capabilities"
import { UpgradeModal } from "@/components/billing/upgrade-modal"
import { errorMessage, useOpportunities } from "@/lib/dashboard-data"
import { appreciationRows, formatGain, gainPercentage, purchaseDate } from "@/lib/appreciation-view"
import type { PropertyOpportunityItem } from "@/lib/api"
import "./appreciation.css"

const PAGE_SIZE = 10
const FOOTNOTE = "Estimated gain since purchase. Estimates refresh when a property's home value is updated."

function Loading() {
  return <div className="appreciation-loading" role="status" aria-label="Loading top appreciating properties" aria-busy="true">
    <div className="appreciation-summary">{[0, 1].map(i => <div className="appreciation-tile" key={i}><div className="appreciation-skeleton" /><div className="appreciation-skeleton appreciation-skeleton-value" /></div>)}</div>
    <div className="appreciation-card">{[0, 1, 2].map(i => <div className="appreciation-skeleton-row" key={i}><div className="appreciation-skeleton" /><div className="appreciation-skeleton" /></div>)}</div>
  </div>
}

function ViewProperty({ property }: { property: PropertyOpportunityItem }) {
  return <Link className="appreciation-button" href={`/properties?id=${encodeURIComponent(property.property_id)}`} aria-label={`View property: ${property.address || property.property_name}`}>View property</Link>
}

export default function TopAppreciatingPropertiesPage() {
  const access = useFeatureAccess("property_valuation")
  const { refresh: refreshAccess } = useCapabilities()
  const request = useOpportunities(shouldRequestPaidData(access))
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [shown, setShown] = useState(PAGE_SIZE)
  const [sort, setSort] = useState<"gain" | "bought">("gain")
  const [ascending, setAscending] = useState(false)
  const locked = access === "locked" || isAccessDenied(request.error)
  const failed = access === "unavailable" || Boolean(request.error)
  const loading = !locked && !failed && (access === "unknown" || request.isLoading)
  const properties = request.data?.properties ?? []
  const gaining = properties.filter(p => Number.isFinite(p.appreciation_amount) && p.appreciation_amount > 0)
  const total = gaining.reduce((sum, p) => sum + p.appreciation_amount, 0)
  const ranked = appreciationRows(properties)
  const ranks = new Map(ranked.map((p, i) => [p.property_id, i + 1]))
  const rows = appreciationRows(properties, sort, ascending)
  const visible = rows.slice(0, shown)
  const more = Math.min(PAGE_SIZE, Math.max(0, rows.length - shown))

  function changeSort(next: "gain" | "bought") {
    setAscending(next === sort ? !ascending : false)
    setSort(next)
  }
  function retry() {
    if (access === "unavailable") refreshAccess()
    else void request.refresh().catch(() => {})
  }
  const SortIcon = ascending ? ArrowUp : ArrowDown

  return <div className="appreciation-page">
    {locked ? <div className="appreciation-card appreciation-state" role="status">
      <span className="appreciation-lock"><LockKeyhole size={24} aria-hidden /></span>
      <h2>Top appreciating is available on a paid plan.</h2>
      <button className="appreciation-button appreciation-primary" onClick={() => setUpgradeOpen(true)}>Upgrade plan</button>
    </div> : loading ? <Loading /> : failed ? <div className="appreciation-card appreciation-state" role="alert">
      <h2>Couldn&apos;t load top appreciating properties.</h2>
      <p>{access === "unavailable" ? "Feature access could not be checked." : errorMessage(request.error)}</p>
      <button className="appreciation-button" onClick={retry}>Retry</button>
    </div> : !gaining.length ? <div className="appreciation-card appreciation-state">
      <h2>No value gains to share yet.</h2><p>Gains appear here once home values update.</p>
      <Link className="appreciation-button" href="/dashboard">Back to dashboard</Link>
    </div> : <>
      <div className="appreciation-summary">
        <div className="appreciation-tile"><h2><span className="appreciation-desktop">Properties gaining value</span><span className="appreciation-mobile">Gaining value</span></h2><p>{gaining.length}</p></div>
        <div className="appreciation-tile"><h2><span className="appreciation-desktop">Total estimated gain</span><span className="appreciation-mobile">Total gain</span></h2><p className="appreciation-gain">{formatGain(total)}</p></div>
        <div className="appreciation-tip"><MessageSquare size={22} aria-hidden /><p>A value update is an easy, welcome reason to get in touch.</p></div>
      </div>
      <div className="appreciation-card appreciation-table-card appreciation-desktop">
        <table>
          <caption className="sr-only">Properties ranked by estimated gain since purchase</caption>
          <thead><tr><th scope="col">#</th><th scope="col">Property</th><th scope="col">Owner</th>
            <th scope="col" aria-sort={sort === "bought" ? ascending ? "ascending" : "descending" : "none"}><button onClick={() => changeSort("bought")}>Bought {sort === "bought" && <SortIcon size={14} aria-hidden />}</button></th>
            <th scope="col" className="appreciation-numeric" aria-sort={sort === "gain" ? ascending ? "ascending" : "descending" : "none"}><button onClick={() => changeSort("gain")}>Est. gain {sort === "gain" && <SortIcon size={14} aria-hidden />}</button></th>
            <th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{visible.map(property => <tr key={property.property_id}>
            <td><span className="appreciation-rank" aria-label={`Rank ${ranks.get(property.property_id)}`}>{ranks.get(property.property_id)}</span></td>
            <td className="appreciation-address"><strong>{property.address || property.property_name}</strong>{property.location && <p>{property.location}</p>}</td>
            <td className="appreciation-owner">{property.client_name}</td>
            <td className="appreciation-date">{purchaseDate(property.last_sale_date)}</td>
            <td className="appreciation-numeric"><strong className={`appreciation-amount ${property.appreciation_amount < 0 ? "appreciation-loss" : "appreciation-gain"}`}>{formatGain(property.appreciation_amount)}</strong>{gainPercentage(property.appreciation_percentage) && <p className="appreciation-percent">{gainPercentage(property.appreciation_percentage)}</p>}</td>
            <td className="appreciation-actions"><ViewProperty property={property} /></td>
          </tr>)}</tbody>
        </table>
        <p className="appreciation-footnote">{FOOTNOTE}</p>
      </div>
      <div className="appreciation-mobile">
        <ol className="appreciation-card appreciation-mobile-list" aria-label="Properties ranked by estimated gain">{visible.map(property => <li key={property.property_id}>
          <div className="appreciation-mobile-line"><span className="appreciation-rank" aria-label={`Rank ${ranks.get(property.property_id)}`}>{ranks.get(property.property_id)}</span><h2 title={property.address || property.property_name}>{property.address || property.property_name}</h2><strong className={property.appreciation_amount < 0 ? "appreciation-loss" : "appreciation-gain"}>{formatGain(property.appreciation_amount)}</strong></div>
          <p className="appreciation-mobile-meta">{[property.client_name, property.location, purchaseDate(property.last_sale_date, true) ? `Bought ${purchaseDate(property.last_sale_date, true)}` : null].filter(Boolean).join(" · ")}</p>
          <div className="appreciation-mobile-actions"><ViewProperty property={property} /></div>
        </li>)}</ol>
        <p className="appreciation-footnote">{FOOTNOTE}</p>
      </div>
      {more > 0 && <button className="appreciation-button appreciation-more" onClick={() => setShown(value => value + PAGE_SIZE)}>Show {more} more</button>}
    </>}
    {upgradeOpen && <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} onChanged={() => { setUpgradeOpen(false); refreshAccess() }} />}
  </div>
}
