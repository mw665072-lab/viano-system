"use client"

import { Bug, Droplet, ExternalLink, Fan, Fence, Hammer, HardHat, House, PaintRoller, PanelsTopLeft, Shield, Sparkles, Tag, Trees, Truck, Warehouse, Waves, Wrench, Zap } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { advertisesFreeEstimates, SHORTLIST_LIMIT, type Contractor, type ContractorTrade } from '@/lib/contractors'

export const panel = 'min-w-0 rounded-[20px] border border-surface-border bg-surface p-4'
export const input = 'w-full min-w-0 rounded-xl border border-control-border bg-control px-3 py-2.5 text-base text-ink placeholder:text-ink-muted'
export const primary = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary-hover disabled:opacity-50'
export const secondary = 'inline-flex min-h-10 items-center justify-center rounded-xl border border-control-border bg-control px-3 py-2 text-sm font-bold hover:bg-control-hover disabled:opacity-50'
export const badge = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold'
export const positive = `${badge} bg-chip-green text-chip-green-ink`
export const neutral = `${badge} bg-chip-gray text-chip-gray-ink`

const icons = {
  roof: House, pipe: Wrench, hammer: Hammer, fan: Fan, zap: Zap, droplet: Droplet, sparkles: Sparkles,
  truck: Truck, 'hard-hat': HardHat, 'panels-top-left': PanelsTopLeft, 'paint-roller': PaintRoller,
  trees: Trees, bug: Bug, waves: Waves, warehouse: Warehouse, fence: Fence, wrench: Wrench, shield: Shield,
}

export function TradeIcon({ icon }: { icon?: string }) {
  const Icon = icon && Object.hasOwn(icons, icon) ? icons[icon as keyof typeof icons] : Wrench
  return <Icon size={17} aria-hidden="true" />
}

export function Initials({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
  return <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-tint text-xs font-extrabold text-primary-strong">{initials}</span>
}

export function navigateButtons(event: KeyboardEvent, columns: number) {
  const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key]
  if (offset === undefined) return
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
  const index = buttons.indexOf(event.target as HTMLButtonElement)
  if (index === -1) return
  event.preventDefault()
  buttons[(index + offset + buttons.length) % buttons.length]?.focus()
}

export function TradeGrid({ trades, activeTrade, choose, mobile = false }: {
  trades: ContractorTrade[]; activeTrade: string; choose: (key: string) => void; mobile?: boolean
}) {
  return <div role="group" aria-label="Services" onKeyDown={event => navigateButtons(event, mobile ? 1 : 3)}
    className={mobile ? 'grid min-w-0 grid-flow-col auto-cols-[6.5rem] gap-2 overflow-x-auto pb-2' : 'grid auto-rows-fr grid-cols-3 gap-2'}>
    {trades.map(trade => (
      <button key={trade.key} type="button" aria-pressed={activeTrade === trade.key} onClick={() => choose(trade.key)}
        className={`flex min-h-11 items-center justify-center gap-1 rounded-xl border p-2 text-xs font-bold ${mobile ? 'shrink-0' : 'min-w-0 flex-col break-words'} ${activeTrade === trade.key ? 'border-primary bg-primary text-white' : 'border-control-border bg-control hover:bg-control-hover'}`}>
        <TradeIcon icon={trade.icon} />{trade.label}
      </button>
    ))}
  </div>
}

export function ContractorCard({ contractor, selected, full, toggle }: {
  contractor: Contractor; selected: boolean; full: boolean; toggle: () => void
}) {
  return <li className={`contractor-result grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-[18px] border p-3 ${selected ? 'border-selected-border bg-primary-tint' : 'border-surface-border bg-surface'}`}>
    <Initials name={contractor.name} />
    <div className="min-w-0">
      <h3 className="text-[15px] font-extrabold break-words">{contractor.name}</h3>
      <p className="text-xs text-ink-muted"><span className="font-bold text-primary-strong">★ {contractor.rating}</span> ({contractor.review_count}) · {contractor.distance_mi} mi{contractor.city && ` · ${contractor.city}`}</p>
      {(advertisesFreeEstimates(contractor) || contractor.licensed?.value === true) && <div className="mt-2 flex flex-wrap gap-1.5">
        {advertisesFreeEstimates(contractor) && <span className={positive}><Tag size={12} aria-hidden="true" />Free estimates advertised</span>}
        {contractor.licensed?.value === true && <span className={neutral}>License verified</span>}
      </div>}
    </div>
    <div className="col-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {contractor.phone && <a className="text-ink-body hover:underline" href={`tel:${contractor.phone.replace(/[^+\d]/g, '')}`}>{contractor.phone}</a>}
      {contractor.gbp_url && <a href={contractor.gbp_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-primary-strong hover:underline">Google reviews <ExternalLink size={12} aria-hidden="true" /></a>}
    </div>
    <div className="contractor-action col-span-2 flex items-center justify-end">
      <button type="button" aria-label={`Add ${contractor.name}`} aria-pressed={selected}
        disabled={!selected && full} onClick={toggle} className={selected ? secondary : primary}>
        {selected ? '✓ Added' : '+ Add'}
      </button>
    </div>
  </li>
}

export function Shortlist({ recipient, selected, intro, setIntro, toggle }: {
  recipient: string; selected: Contractor[]; intro: string; setIntro: (text: string) => void; toggle: (id: string) => void
}) {
  if (!selected.length) return <p className="text-sm text-ink-muted">Add contractors to preview your message.</p>
  return <>
    <ol aria-label="Selected contractors" className="divide-y divide-surface-border">
      {selected.map(row => <li key={row.place_id} className="flex items-center gap-2 py-2">
        <Initials name={row.name} />
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-extrabold">{row.name}</p>
          <p className="text-xs text-ink-muted">★ {row.rating} ({row.review_count})</p>
          {advertisesFreeEstimates(row) && <p className="text-xs font-bold text-chip-green-ink">Free estimates advertised</p>}
        </div>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-control-hover" aria-label={`Remove ${row.name}`} onClick={() => toggle(row.place_id)}>✕</button>
      </li>)}
    </ol>
    <label className="block text-xs font-extrabold uppercase tracking-wide text-ink-muted">Message{recipient ? ` to ${recipient}` : ''}
      <textarea className={`${input} mt-2 resize-y text-sm font-medium normal-case tracking-normal`} rows={6} maxLength={4500} value={intro} onChange={event => setIntro(event.target.value)} />
    </label>
    <div className="rounded-xl border border-control-border bg-control p-3">
      <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink-muted">Google review links in your text</p>
      <ol aria-label="Message entries" className="list-decimal space-y-2 pl-4 text-xs text-ink-body">
        {selected.map(row => <li key={row.place_id} className="break-words">
          <a href={row.gbp_url} target="_blank" rel="noopener noreferrer"
            aria-label={`Read Google reviews for ${row.name}`}
            className="font-bold text-primary-strong underline underline-offset-2">
            {row.name} <ExternalLink className="inline" size={12} aria-hidden="true" />
          </a>
          <span className="ml-1 whitespace-nowrap">{row.rating}★ ({row.review_count})</span>
          {advertisesFreeEstimates(row) && <span className="block text-chip-green-ink">Free estimates advertised</span>}
        </li>)}
      </ol>
    </div>
  </>
}

export function ShortlistCount({ count, total }: { count: number; total: number }) {
  return <span className={neutral} title={`Up to ${SHORTLIST_LIMIT} contractors per message`}>{count} of {total}</span>
}
