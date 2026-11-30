"use client"

import type { ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { label, SYSTEM_TYPES, IMPROVEMENT_CATEGORIES, type DraftForm, type DraftReview, type ReviewedSystem, type Improvement } from '@/lib/onboarding'

export const selectClass = 'w-full rounded-lg border border-gray-200 dark:border-white/20 bg-white dark:bg-[#202020] px-3 py-2 text-sm'
export const actionClass = 'rounded-lg border border-gray-200 dark:border-white/20 px-3 py-2 text-sm font-medium hover:bg-gray-50 dark:hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed'
export function Section({ title, children, description }: { title: string; children: ReactNode; description?: string }) {
    return <section className="rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] p-4 sm:p-6 space-y-4">
        <div><h2 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h2>{description && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</p>}</div>
        {children}
    </section>
}
export function Field({ title, children }: { title: string; children: ReactNode }) {
    return <label className="flex min-w-0 flex-col gap-1.5 text-sm text-gray-700 dark:text-gray-200"><span>{title}</span>{children}</label>
}
export function IdentityFields({ form, review, change }: { form: DraftForm; review: DraftReview; change: (patch: Partial<DraftForm>) => void }) {
    const identityKeys = ['client_name', 'address', 'city', 'state', 'zip_code', 'inspection_date', 'last_sale_date', 'last_sale_price'] as const
    const suggestions = review.jobs.filter(job => job.status === 'completed' && job.result.identity).flatMap(job => identityKeys.flatMap(key => {
        const raw = job.result.identity?.[key]
        const value = key.endsWith('_date') && typeof raw === 'string' ? raw.slice(0, 10) : raw
        return value != null && value !== '' && value !== form[key] ? [{ jobId: job.job_id, documentId: job.document_id, key, value }] : []
    }))
    return <Section title="Property & homeowner" description="Save a draft at any time. An inspection date and documents are optional.">
        {suggestions.length > 0 && <details className="rounded-xl bg-orange-50 dark:bg-orange-500/10 p-4 text-sm space-y-3"><summary className="cursor-pointer font-medium">Extracted property suggestions</summary><p>Review each suggestion before replacing an existing value.</p>{suggestions.map(item => <div key={`${item.jobId}:${item.key}`} className="flex flex-wrap justify-between items-center gap-3"><div className="min-w-0 break-words"><p>{label(item.key)}: {item.value}</p><p className="text-xs text-gray-500">{review.documents.find(doc => doc.document_id === item.documentId)?.filename ?? 'Inspection report'}</p></div><button type="button" className={actionClass} onClick={() => change({ [item.key]: item.value })}>Use {label(item.key).toLowerCase()}</button></div>)}</details>}
        <div className="grid sm:grid-cols-2 gap-4">
            {(['client_name', 'address', 'city', 'state', 'zip_code'] as const).map(key => <Field key={key} title={`${key === 'client_name' ? 'Homeowner name' : label(key)} *`}>
                <Input value={form[key] ?? ''} maxLength={key === 'state' ? 60 : key === 'zip_code' ? 10 : key === 'address' ? 500 : 200} onChange={e => change({ [key]: e.target.value })} autoComplete="off" />
            </Field>)}
            <Field title="Inspection date"><Input type="date" value={form.inspection_date ?? ''} onChange={e => change({ inspection_date: e.target.value || null })} /></Field>
            <Field title="Last sale price (optional)"><Input type="number" min="0" step="1" value={form.last_sale_price ?? ''} onChange={e => change({ last_sale_price: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
            <Field title="Last sale date (optional)"><Input type="date" value={form.last_sale_date ?? ''} onChange={e => change({ last_sale_date: e.target.value || null })} /></Field>
        </div>
        {!form.inspection_date && <p className="text-sm text-amber-700 dark:text-amber-300">Without an inspection date, only independently dated system reminders can be generated. A property with no dated facts can be saved without reminders.</p>}
    </Section>
}

export function SystemFields({ form, review, change }: { form: DraftForm; review: DraftReview; change: (patch: Partial<DraftForm>) => void }) {
    const accepted = new Set(form.reviewed_systems.map(system => system.system_key))
    const suggestions = review.jobs.flatMap(job => job.status === 'completed' ? job.result.system_suggestions ?? [] : [])
        .filter((system, index, all) => !accepted.has(system.system_key) && all.findIndex(other => other.system_key === system.system_key) === index)
    const sourceName = (id?: string | null) => review.documents.find(doc => doc.document_id === id)?.filename ?? 'Manual entry'
    const update = (index: number, patch: Partial<ReviewedSystem>) => change({ reviewed_systems: form.reviewed_systems.map((row, i) => i === index ? { ...row, ...patch } : row) })
    return <Section title="Review property systems" description="Only systems you accept or enter below are used. For overlapping reports, choose the correct source and give separate units distinct names.">
        {suggestions.length > 0 && <div className="rounded-xl bg-orange-50 dark:bg-orange-500/10 p-4 space-y-3">
            <h3 className="text-sm font-semibold">Extracted suggestions — not yet accepted</h3>
            {suggestions.map(system => <div key={system.system_key} className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-100 dark:border-white/10 pb-3">
                <div><p className="text-sm font-medium">{label(system.system_type)} {system.name && `· ${system.name}`} · {system.age_at_inspection == null ? 'Age unknown' : `${system.age_at_inspection} years at inspection`}</p><p className="text-xs text-gray-500 break-all">{sourceName(system.source_document_id)}</p></div>
                <button type="button" className={actionClass} onClick={() => change({ reviewed_systems: [...form.reviewed_systems, { ...system }] })}>Accept system</button>
            </div>)}
            <p className="text-xs text-gray-500">Leave unwanted or duplicate suggestions unaccepted.</p>
        </div>}
        {form.reviewed_systems.length === 0 && <p className="text-sm text-gray-500">No systems accepted yet. Add them manually or upload a report below.</p>}
        {form.reviewed_systems.map((system, index) => <div key={system.system_key} className="rounded-xl border border-gray-200 dark:border-white/10 p-4 space-y-3">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <Field title="System type"><select className={selectClass} value={system.system_type} onChange={e => update(index, { system_type: e.target.value })}>{SYSTEM_TYPES.map(type => <option key={type} value={type}>{label(type)}</option>)}</select></Field>
                <Field title="Unit name"><Input value={system.name} maxLength={120} placeholder="e.g. Upstairs unit" onChange={e => update(index, { name: e.target.value })} /></Field>
                <Field title="Brand (optional)"><Input value={system.brand} maxLength={120} onChange={e => update(index, { brand: e.target.value })} /></Field>
                <Field title="Age at inspection (years)"><Input type="number" min="0" max="300" step="0.1" value={system.age_at_inspection ?? ''} placeholder="Unknown" onChange={e => update(index, { age_at_inspection: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
                <Field title="Source document"><select className={selectClass} value={system.source_document_id ?? ''} onChange={e => update(index, { source_document_id: e.target.value || null })}><option value="">Manual entry</option>{review.documents.map(doc => <option key={doc.document_id} value={doc.document_id}>{doc.filename}</option>)}</select></Field>
            </div>
            <button type="button" className={`${actionClass} text-red-600`} onClick={() => change({ reviewed_systems: form.reviewed_systems.filter((_, i) => i !== index) })}>Remove system</button>
        </div>)}
        <button type="button" className={actionClass} disabled={form.reviewed_systems.length >= 100} onClick={() => change({ reviewed_systems: [...form.reviewed_systems, { system_key: `manual:${crypto.randomUUID()}`, system_type: 'hvac', name: '', brand: '', age_at_inspection: null }] })}>Add system manually</button>
    </Section>
}

export function ImprovementFields({ form, review, change }: { form: DraftForm; review: DraftReview; change: (patch: Partial<DraftForm>) => void }) {
    const update = (index: number, patch: Partial<Improvement>) => change({ improvements: form.improvements.map((row, i) => i === index ? { ...row, ...patch } : row) })
    return <Section title="Improvements & negotiated wins" description="Record replacements, repairs and improvements. Costs, notes and credit details stay private. Only full replacements affect system age.">
        {review.legacy_wins_needing_review && <details className="rounded-lg bg-gray-50 dark:bg-white/5 p-3 text-sm"><summary className="cursor-pointer font-medium">Previous notes — review for accuracy</summary><p className="mt-2 whitespace-pre-wrap break-words">{review.legacy_wins_needing_review}</p><p className="mt-2 text-gray-500">Confirm the details below. Missing installation years are not inferred.</p></details>}
        {form.improvements.map((row, index) => <div key={row.improvement_id ?? index} className="rounded-xl border border-gray-200 dark:border-white/10 p-4 space-y-3">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <Field title="Improvement category"><select className={selectClass} value={row.category} onChange={e => update(index, { category: e.target.value as Improvement['category'], system_key: null, roof_type: null })}>{IMPROVEMENT_CATEGORIES.map(type => <option key={type} value={type}>{label(type)}</option>)}</select></Field>
                <Field title="Work completed"><select className={selectClass} value={row.work_type} onChange={e => update(index, { work_type: e.target.value as Improvement['work_type'], scope: null })}>{['unknown', 'replacement', 'repair', 'maintenance'].map(type => <option key={type} value={type}>{label(type)}</option>)}</select></Field>
                {row.work_type === 'replacement' && <Field title="Replacement scope"><select className={selectClass} value={row.scope ?? ''} onChange={e => update(index, { scope: e.target.value as Improvement['scope'] || null })}><option value="">Select scope</option><option value="full">Full replacement</option><option value="partial">Partial replacement</option></select></Field>}
                <Field title="Installation / work year"><Input type="number" min="1800" max={new Date().getFullYear()} step="1" value={row.installed_year ?? ''} placeholder="Unknown" onChange={e => update(index, { installed_year: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
                <Field title="Specific system / unit"><select className={selectClass} value={row.system_key ?? ''} onChange={e => update(index, { system_key: e.target.value || null })}><option value="">No specific unit selected</option>{form.reviewed_systems.filter(s => s.system_type.startsWith('roof_') ? row.category === 'roof' : s.system_type === 'water_heater_tankless' ? row.category === 'water_heater' : s.system_type === row.category).map(s => <option key={s.system_key} value={s.system_key}>{label(s.system_type)} {s.name}</option>)}</select></Field>
                {row.category === 'roof' && <Field title="Roof material"><select className={selectClass} value={row.roof_type ?? ''} onChange={e => update(index, { roof_type: e.target.value as Improvement['roof_type'] || null })}><option value="">Unknown</option>{['shingle', 'tile', 'metal', 'other'].map(type => <option key={type} value={type}>{label(type)}</option>)}</select></Field>}
                <Field title="Estimated value (USD, private)"><Input type="number" min="0" step="0.01" value={row.estimated_value ?? ''} onChange={e => update(index, { estimated_value: e.target.value || null })} /></Field>
                <Field title="Claimed added useful life (years)"><Input type="number" min="0" max="100" step="1" value={row.claimed_added_useful_life_years ?? ''} onChange={e => update(index, { claimed_added_useful_life_years: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
                <Field title="Supporting document"><select className={selectClass} value={row.source_document_id ?? ''} onChange={e => update(index, { source_document_id: e.target.value || null })}><option value="">No document linked</option>{review.documents.map(doc => <option key={doc.document_id} value={doc.document_id}>{doc.filename}</option>)}</select></Field>
            </div>
            <Field title="Description"><Input value={row.description ?? ''} maxLength={500} onChange={e => update(index, { description: e.target.value || null })} /></Field>
            <Field title="Private notes"><textarea className={selectClass} value={row.notes ?? ''} maxLength={4000} rows={2} onChange={e => update(index, { notes: e.target.value || null })} /></Field>
            <p className="text-xs text-gray-500">Repairs, partial replacements, estimated values and claimed life extensions do not change age or valuation rules.</p>
            <button type="button" className={`${actionClass} text-red-600`} onClick={() => change({ improvements: form.improvements.filter((_, i) => i !== index) })}>Remove improvement</button>
        </div>)}
        <button type="button" className={actionClass} disabled={form.improvements.length >= 100} onClick={() => change({ improvements: [...form.improvements, { category: 'hvac', work_type: 'unknown', currency: 'USD' }] })}>Add improvement</button>
        <div className="border-t border-gray-100 dark:border-white/10 pt-4 space-y-3">
            <Field title="Credits received"><select className={selectClass} value={form.credits.status} onChange={e => change({ credits: { status: e.target.value as DraftForm['credits']['status'], types: e.target.value === 'selected' ? ['seller_credit'] : [] } })}><option value="unanswered">Not answered</option><option value="selected">Credits received</option><option value="none">No credits</option><option value="unsure">Unsure</option></select></Field>
            {form.credits.status === 'selected' && <div className="flex flex-wrap gap-5">{(['seller_credit', 'repair_credit'] as const).map(type => <label key={type} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.credits.types.includes(type)} onChange={e => { const types = e.target.checked ? [...form.credits.types, type] : form.credits.types.filter(t => t !== type); change({ credits: { status: types.length ? 'selected' : 'unanswered', types } }) }} />{label(type)}</label>)}</div>}
        </div>
    </Section>
}
