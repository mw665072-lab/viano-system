"use client"

import { useState, type ReactNode } from 'react'
import { Check, FileText, Home, Info, Lock, Plus, Trophy, Wrench, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { isBlankImprovement, label, SYSTEM_TYPES, type DraftForm, type DraftReview, type ReviewedSystem, type Improvement } from '@/lib/onboarding'

export const selectClass = 'w-full h-11 rounded-xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#202020] px-3 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#E8730A]/30 focus:border-[#E8730A] disabled:opacity-60'
export const inputClass = 'h-11 rounded-xl border-gray-200 dark:border-white/15 bg-white dark:bg-[#202020] focus-visible:ring-2 focus-visible:ring-[#E8730A]/30 focus-visible:border-[#E8730A]'
export const actionClass = 'inline-flex items-center justify-center gap-1.5 rounded-full border border-gray-200 dark:border-white/15 bg-white dark:bg-transparent px-4 py-2 text-sm font-medium text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed transition-colors'
export const primaryClass = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E8730A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#d1670a] disabled:opacity-50 disabled:cursor-not-allowed transition-colors'

export function Badge({ children, tone = 'gray' }: { children: ReactNode; tone?: 'gray' | 'green' | 'orange' }) {
    const tones = {
        gray: 'border-gray-200 bg-gray-100 text-gray-500 dark:border-white/10 dark:bg-white/10 dark:text-gray-300',
        green: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
        orange: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300',
    }
    return <span className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${tones[tone]}`}>{children}</span>
}

export function Section({ title, children, description, icon, badges, id, flush }: { title: string; children: ReactNode; description?: string; icon?: ReactNode; badges?: ReactNode; id?: string; flush?: boolean }) {
    return <section id={id} className="scroll-mt-6 rounded-[24px] border border-gray-200/80 dark:border-white/10 bg-white dark:bg-[#1a1a1a] shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:px-7 sm:pt-6 sm:pb-4">
            <div className="flex items-start gap-3 min-w-0">
                {icon && <div className="w-11 h-11 rounded-full bg-orange-50 dark:bg-orange-500/15 text-[#E8730A] flex items-center justify-center flex-shrink-0 [&_svg]:w-5 [&_svg]:h-5">{icon}</div>}
                <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-white">{title}</h2>
                    {description && <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{description}</p>}
                </div>
            </div>
            {badges && <div className="flex flex-wrap gap-2">{badges}</div>}
        </div>
        <div className={flush ? 'pb-2' : 'px-4 pb-5 sm:px-7 sm:pb-6 space-y-4'}>{children}</div>
    </section>
}
export function Field({ title, children }: { title: string; children: ReactNode }) {
    return <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-gray-700 dark:text-gray-200"><span>{title}</span>{children}</label>
}
export function Note({ icon = 'info', children }: { icon?: 'info' | 'lock'; children: ReactNode }) {
    const Icon = icon === 'lock' ? Lock : Info
    return <p className="flex items-start gap-2 text-sm text-gray-500 dark:text-gray-400"><Icon className="w-4 h-4 mt-0.5 flex-shrink-0" /><span>{children}</span></p>
}

function InspectionCallout({ onUploadPdf }: { onUploadPdf: () => void }) {
    return <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-dashed border-gray-300 dark:border-white/15 p-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-lg bg-gray-100 dark:bg-white/10 flex items-center justify-center flex-shrink-0"><FileText className="w-4 h-4 text-gray-500" /></div>
            <p className="text-sm text-gray-700 dark:text-gray-300"><b className="font-semibold text-gray-900 dark:text-white">Have the inspection?</b> Upload the 4-point or home inspection and Viano fills these details for you.</p>
        </div>
        <button type="button" className={`${actionClass} self-start sm:self-auto`} onClick={onUploadPdf}>Upload PDF</button>
    </div>
}

export function IdentityFields({ form, review, change, onUploadPdf }: { form: DraftForm; review: DraftReview; change: (patch: Partial<DraftForm>) => void; onUploadPdf?: () => void }) {
    const identityKeys = ['client_name', 'address', 'city', 'state', 'zip_code', 'inspection_date', 'last_sale_date', 'last_sale_price'] as const
    const suggestions = review.jobs.filter(job => job.status === 'completed' && job.result.identity).flatMap(job => identityKeys.flatMap(key => {
        const raw = job.result.identity?.[key]
        const value = key.endsWith('_date') && typeof raw === 'string' ? raw.slice(0, 10) : raw
        return value != null && value !== '' && value !== form[key] ? [{ jobId: job.job_id, documentId: job.document_id, key, value }] : []
    }))
    return <Section icon={<Home />} title="Property & homeowner" description="Save a draft at any time. An inspection date and documents are optional." badges={<Badge>Required</Badge>}>
        {onUploadPdf && <InspectionCallout onUploadPdf={onUploadPdf} />}
        {suggestions.length > 0 && <details className="rounded-2xl border border-dashed border-orange-200 dark:border-orange-500/30 bg-orange-50/60 dark:bg-orange-500/10 p-4 text-sm">
            <summary className="cursor-pointer font-semibold text-gray-900 dark:text-white">Extracted property suggestions</summary>
            <p className="mt-2 text-gray-500 dark:text-gray-400">Review each suggestion before replacing an existing value.</p>
            <div className="mt-3 space-y-3">{suggestions.map(item => <div key={`${item.jobId}:${item.key}`} className="flex flex-wrap justify-between items-center gap-3">
                <div className="min-w-0 break-words"><p className="font-medium">{label(item.key)}: {item.value}</p><p className="text-xs text-gray-500">{review.documents.find(doc => doc.document_id === item.documentId)?.filename ?? 'Inspection report'}</p></div>
                <button type="button" className={actionClass} onClick={() => change({ [item.key]: item.value })}>Use {label(item.key).toLowerCase()}</button>
            </div>)}</div>
        </details>}
        <div className="grid sm:grid-cols-2 gap-4">
            {(['client_name', 'address', 'city', 'state', 'zip_code'] as const).map(key => <Field key={key} title={`${key === 'client_name' ? 'Homeowner name' : label(key)} *`}>
                <Input className={inputClass} value={form[key] ?? ''} maxLength={key === 'state' ? 60 : key === 'zip_code' ? 10 : key === 'address' ? 500 : 200} onChange={e => change({ [key]: e.target.value })} autoComplete="off" />
            </Field>)}
            <Field title="Inspection date"><Input className={inputClass} type="date" value={form.inspection_date ?? ''} onChange={e => change({ inspection_date: e.target.value || null })} /></Field>
            <Field title="Last sale price (optional)"><Input className={inputClass} type="number" min="0" step="1" value={form.last_sale_price ?? ''} onChange={e => change({ last_sale_price: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
            <Field title="Last sale date (optional)"><Input className={inputClass} type="date" value={form.last_sale_date ?? ''} onChange={e => change({ last_sale_date: e.target.value || null })} /></Field>
        </div>
        {!form.inspection_date && <p className="rounded-xl bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">Without an inspection date, only independently dated system reminders can be generated. A property with no dated facts can be saved without reminders.</p>}
    </Section>
}

export function SystemFields({ form, review, change }: { form: DraftForm; review: DraftReview; change: (patch: Partial<DraftForm>) => void }) {
    const accepted = new Set(form.reviewed_systems.map(system => system.system_key))
    const suggestions = review.jobs.flatMap(job => job.status === 'completed' ? job.result.system_suggestions ?? [] : [])
        .filter((system, index, all) => !accepted.has(system.system_key) && all.findIndex(other => other.system_key === system.system_key) === index)
    const sourceName = (id?: string | null) => review.documents.find(doc => doc.document_id === id)?.filename ?? 'Manual entry'
    const update = (index: number, patch: Partial<ReviewedSystem>) => change({ reviewed_systems: form.reviewed_systems.map((row, i) => i === index ? { ...row, ...patch } : row) })
    return <Section icon={<Wrench />} title="Property systems" description="Only systems you accept or enter below are used. For overlapping reports, choose the correct source and give separate units distinct names."
        badges={form.reviewed_systems.length > 0 ? <Badge tone="green">{form.reviewed_systems.length} accepted</Badge> : undefined}>
        {suggestions.length > 0 && <div className="rounded-2xl border border-dashed border-orange-200 dark:border-orange-500/30 bg-orange-50/60 dark:bg-orange-500/10 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Extracted suggestions — not yet accepted</h3>
            {suggestions.map(system => <div key={system.system_key} className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-100 dark:border-white/10 pb-3 last:border-0 last:pb-0">
                <div className="min-w-0"><p className="text-sm font-medium">{label(system.system_type)} {system.name && `· ${system.name}`} · {system.age_at_inspection == null ? 'Age unknown' : `${system.age_at_inspection} years at inspection`}</p><p className="text-xs text-gray-500 break-all">{sourceName(system.source_document_id)}</p></div>
                <button type="button" className={actionClass} onClick={() => change({ reviewed_systems: [...form.reviewed_systems, { ...system }] })}><Check className="w-4 h-4" />Accept system</button>
            </div>)}
            <p className="text-xs text-gray-500">Leave unwanted or duplicate suggestions unaccepted.</p>
        </div>}
        {form.reviewed_systems.length === 0 && <p className="text-sm text-gray-500 dark:text-gray-400">No systems accepted yet. Add them manually or upload a report.</p>}
        {form.reviewed_systems.map((system, index) => <div key={system.system_key} className="rounded-2xl border border-gray-200 dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-gray-900 dark:text-white">{label(system.system_type)}{system.name ? ` · ${system.name}` : ''}</p>
                <button type="button" aria-label={`Remove system ${label(system.system_type)} ${system.name}`.trim()} title="Remove system" className="p-1 text-gray-400 hover:text-red-600" onClick={() => change({ reviewed_systems: form.reviewed_systems.filter((_, i) => i !== index) })}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <Field title="System type"><select className={selectClass} value={system.system_type} onChange={e => update(index, { system_type: e.target.value })}>{SYSTEM_TYPES.map(type => <option key={type} value={type}>{label(type)}</option>)}</select></Field>
                <Field title="Unit name"><Input className={inputClass} value={system.name} maxLength={120} placeholder="e.g. Upstairs unit" onChange={e => update(index, { name: e.target.value })} /></Field>
                <Field title="Brand (optional)"><Input className={inputClass} value={system.brand} maxLength={120} onChange={e => update(index, { brand: e.target.value })} /></Field>
                <Field title="Age at inspection (years)"><Input className={inputClass} type="number" min="0" max="300" step="0.1" value={system.age_at_inspection ?? ''} placeholder="Unknown" onChange={e => update(index, { age_at_inspection: e.target.value === '' ? null : Number(e.target.value), age_basis: null })} /></Field>
                <Field title="Source document"><select className={selectClass} value={system.source_document_id ?? ''} onChange={e => update(index, { source_document_id: e.target.value || null })}><option value="">Manual entry</option>{review.documents.map(doc => <option key={doc.document_id} value={doc.document_id}>{doc.filename}</option>)}</select></Field>
            </div>
        </div>)}
        <button type="button" className={`${actionClass} border-dashed border-orange-300 text-[#C45F08] dark:text-orange-300`} disabled={form.reviewed_systems.length >= 100} onClick={() => change({ reviewed_systems: [...form.reviewed_systems, { system_key: `manual:${crypto.randomUUID()}`, system_type: 'hvac', name: '', brand: '', age_at_inspection: null }] })}><Plus className="w-4 h-4" />Add system manually</button>
    </Section>
}

const TILES: Improvement['category'][] = ['roof', 'hvac', 'water_heater', 'electrical', 'plumbing', 'pool_equipment', 'appliances', 'windows', 'solar']
const sentence = (value: string) => value === 'hvac' ? 'HVAC' : label(value).charAt(0) + label(value).slice(1).toLowerCase()

export function ImprovementFields({ form, review, change }: { form: DraftForm; review: DraftReview; change: (patch: Partial<DraftForm>) => void }) {
    const unitsFor = (category: string) => form.reviewed_systems.filter(s => s.system_type.startsWith('roof_') ? category === 'roof' : s.system_type === 'water_heater_tankless' ? category === 'water_heater' : s.system_type === category)
    const [open, setOpenOnly] = useState<Improvement['category'] | null>(null)
    const [asking, setAsking] = useState(false)   // whether to remove what is filled in for the open category
    const setOpen = (category: Improvement['category'] | null) => { setOpenOnly(category); setAsking(false) }
    const update = (index: number, patch: Partial<Improvement>) => change({ improvements: form.improvements.map((row, i) => i === index ? { ...row, ...patch } : row) })
    const add = (category: Improvement['category']) => { change({ improvements: [...form.improvements, { category, work_type: 'unknown', currency: 'USD' }] }); setOpen(category) }
    const rowsFor = (category: Improvement['category']) => form.improvements.map((row, index) => ({ row, index })).filter(item => item.row.category === category)
    const tiles = form.improvements.some(row => row.category === 'other') ? [...TILES, 'other' as const] : TILES
    const dated = form.improvements.filter(row => row.installed_year != null).length
    const tileClick = (category: Improvement['category']) => {
        const rows = rowsFor(category)
        if (!rows.length) { if (form.improvements.length < 100) add(category) }
        else if (rows.every(item => isBlankImprovement(item.row))) clear(category)
        else if (open !== category) setOpen(category)
        else if (asking) setOpen(null)
        else setAsking(true)
    }
    const clear = (category: Improvement['category']) => {
        change({ improvements: form.improvements.filter(row => row.category !== category) })
        if (open === category) setOpen(null)
    }
    const remove = (index: number) => {
        const category = form.improvements[index].category
        const left = form.improvements.filter((_, i) => i !== index)
        change({ improvements: left })
        if (!left.some(row => row.category === category)) setOpen(null)
    }
    const credits = form.credits
    const toggleType = (type: 'seller_credit' | 'repair_credit') => {
        const current = credits.status === 'selected' ? credits.types : []
        const types = current.includes(type) ? current.filter(t => t !== type) : [...current, type]
        change({ credits: { status: types.length ? 'selected' : 'unanswered', types } })
    }
    const setStatus = (status: 'none' | 'unsure') => change({ credits: { status: credits.status === status ? 'unanswered' : status, types: [] } })
    const pill = (active: boolean, dashed = false) => `inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${active
        ? 'border-[#E8730A] bg-[#E8730A] text-white'
        : `${dashed ? 'border-dashed' : ''} border-gray-300 dark:border-white/20 bg-white dark:bg-transparent text-gray-700 dark:text-gray-200 hover:border-gray-400`}`

    return <Section icon={<Trophy />} title="Improvements before closing" description="Dated replacements are what let Viano time reminders instead of guessing."
        badges={<>{dated > 0 && <Badge tone="green">{dated} dated</Badge>}<Badge>Recommended</Badge></>}>
        {review.legacy_wins_needing_review && <details className="rounded-2xl bg-gray-50 dark:bg-white/5 p-4 text-sm"><summary className="cursor-pointer font-semibold">Previous notes — review for accuracy</summary><p className="mt-2 whitespace-pre-wrap break-words">{review.legacy_wins_needing_review}</p><p className="mt-2 text-gray-500">Confirm the details below. Missing installation years are not inferred.</p></details>}

        <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">What was repaired or replaced?</h3>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                {tiles.map(category => {
                    const rows = rowsFor(category), active = rows.length > 0
                    const year = rows.find(item => item.row.installed_year != null)?.row.installed_year
                    return <button key={category} type="button" aria-pressed={active} aria-expanded={active ? open === category : undefined} onClick={() => tileClick(category)}
                        className={`flex items-center justify-between gap-2 min-h-[52px] rounded-xl border px-3 sm:px-5 text-left text-sm sm:text-base font-medium transition-colors ${active
                            ? `border-[#E8730A] bg-[#E8730A] text-white ${open === category ? 'ring-2 ring-offset-2 ring-[#E8730A]/40 dark:ring-offset-[#1a1a1a]' : ''}`
                            : 'border-gray-200 dark:border-white/15 bg-white dark:bg-transparent text-gray-800 dark:text-gray-200 hover:border-gray-300'}`}>
                        <span className="flex items-center gap-2 min-w-0">{active && <Check className="w-4 h-4 flex-shrink-0" />}<span className="truncate">{sentence(category)}{rows.length > 1 ? ` ×${rows.length}` : ''}</span></span>
                        {year != null && <span className="rounded-md bg-white/20 px-2 py-0.5 text-xs sm:text-sm font-semibold">{year}</span>}
                    </button>
                })}
            </div>
            {!form.improvements.some(row => row.category === 'other') && <button type="button" className="text-sm font-medium text-[#C45F08] dark:text-orange-300 hover:underline" disabled={form.improvements.length >= 100} onClick={() => add('other')}>+ Something else</button>}
            <Note>Year only when you know it. Left blank means unknown, never assumed new.</Note>
        </div>

        {open && rowsFor(open).length > 0 && <div className="rounded-2xl border border-orange-200 dark:border-orange-500/30 bg-orange-50/40 dark:bg-orange-500/5 p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{sentence(open)} details</h3>
                <div className="flex items-center gap-4">
                    <button type="button" className="text-sm font-medium text-red-600 hover:underline dark:text-red-400" onClick={() => rowsFor(open).every(item => isBlankImprovement(item.row)) ? clear(open) : setAsking(true)}>Remove {sentence(open)}</button>
                    <button type="button" className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:hover:text-gray-200" onClick={() => setOpen(null)}>Done</button>
                </div>
            </div>
            {asking && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <p>Unselect {sentence(open)}? The details below will be removed.</p>
                <div className="flex flex-wrap gap-2">
                    <button type="button" className={`${actionClass} text-red-600 dark:text-red-400`} onClick={() => clear(open)}>Yes, remove</button>
                    <button type="button" className={actionClass} onClick={() => setAsking(false)}>Keep it</button>
                </div>
            </div>}
            {rowsFor(open).map(({ row, index }, n) => <div key={row.improvement_id ?? index} className={`space-y-3 ${n ? 'border-t border-orange-100 dark:border-white/10 pt-4' : ''}`}>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <Field title="Installation / work year"><Input className={inputClass} type="number" min="1800" max={new Date().getFullYear()} step="1" value={row.installed_year ?? ''} placeholder="Unknown" onChange={e => update(index, { installed_year: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
                    <Field title="Work completed"><select className={selectClass} value={row.work_type} onChange={e => update(index, { work_type: e.target.value as Improvement['work_type'], scope: null })}>{['unknown', 'replacement', 'repair', 'maintenance'].map(type => <option key={type} value={type}>{label(type)}</option>)}</select></Field>
                    {row.work_type === 'replacement' && <Field title="Replacement scope"><select className={selectClass} value={row.scope ?? ''} onChange={e => update(index, { scope: e.target.value as Improvement['scope'] || null })}><option value="">Select scope</option><option value="full">Full replacement</option><option value="partial">Partial replacement</option></select></Field>}
                    {/* Units are known only after confirmation; if several match, Viano asks then. */}
                    {unitsFor(row.category).length > 0 && <Field title="Specific system / unit"><select className={selectClass} value={row.system_key ?? ''} onChange={e => update(index, { system_key: e.target.value || null })}><option value="">No specific unit selected</option>{unitsFor(row.category).map(s => <option key={s.system_key} value={s.system_key}>{label(s.system_type)} {s.name}</option>)}</select></Field>}
                    {row.category === 'roof' && <Field title="Roof material"><select className={selectClass} value={row.roof_type ?? ''} onChange={e => update(index, { roof_type: e.target.value as Improvement['roof_type'] || null })}><option value="">Unknown</option>{['shingle', 'tile', 'metal', 'other'].map(type => <option key={type} value={type}>{label(type)}</option>)}</select></Field>}
                    <Field title="Estimated value (USD, private)"><Input className={inputClass} type="number" min="0" step="0.01" value={row.estimated_value ?? ''} onChange={e => update(index, { estimated_value: e.target.value || null })} /></Field>
                    <Field title="Claimed added useful life (years)"><Input className={inputClass} type="number" min="0" max="100" step="1" value={row.claimed_added_useful_life_years ?? ''} onChange={e => update(index, { claimed_added_useful_life_years: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
                    <Field title="Supporting document"><select className={selectClass} value={row.source_document_id ?? ''} onChange={e => update(index, { source_document_id: e.target.value || null })}><option value="">No document linked</option>{review.documents.map(doc => <option key={doc.document_id} value={doc.document_id}>{doc.filename}</option>)}</select></Field>
                </div>
                <Field title={row.category === 'other' ? 'Description *' : 'Description'}><Input className={inputClass} value={row.description ?? ''} maxLength={500} onChange={e => update(index, { description: e.target.value || null })} /></Field>
                <Field title="Private notes"><textarea className={`${selectClass} h-auto py-2`} value={row.notes ?? ''} maxLength={4000} rows={2} onChange={e => update(index, { notes: e.target.value || null })} /></Field>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-gray-500">Repairs, partial replacements, estimated values and claimed life extensions do not change age or valuation rules.</p>
                    {rowsFor(open).length > 1 && <button type="button" className={`${actionClass} text-red-600 dark:text-red-400`} onClick={() => remove(index)}>Remove this entry</button>}
                </div>
            </div>)}
            <button type="button" className="text-sm font-medium text-[#C45F08] dark:text-orange-300 hover:underline" disabled={form.improvements.length >= 100} onClick={() => add(open)}>+ Add another {sentence(open).toLowerCase()} entry</button>
        </div>}

        <div className="border-t border-gray-100 dark:border-white/10 pt-5 space-y-3">
            <div role="group" aria-label="Credits negotiated" className="flex flex-col lg:flex-row lg:items-center gap-3">
                <span className="text-sm font-semibold text-gray-800 dark:text-gray-200 lg:mr-2">Credits negotiated</span>
                <div className="flex flex-wrap gap-2 flex-1">
                    {(['seller_credit', 'repair_credit'] as const).map(type => { const on = credits.status === 'selected' && credits.types.includes(type); return <button key={type} type="button" aria-pressed={on} className={pill(on)} onClick={() => toggleType(type)}>{on && <Check className="w-4 h-4" />}{label(type)[0] + label(type).slice(1).toLowerCase()}</button> })}
                </div>
                <div className="flex flex-wrap gap-2">
                    <button type="button" aria-pressed={credits.status === 'none'} className={pill(credits.status === 'none', true)} onClick={() => setStatus('none')}>None of these</button>
                    <button type="button" aria-pressed={credits.status === 'unsure'} className={pill(credits.status === 'unsure', true)} onClick={() => setStatus('unsure')}>Not sure</button>
                </div>
            </div>
            <Note icon="lock">Used to time reminders for this home. Not shared with the client.</Note>
        </div>
    </Section>
}
