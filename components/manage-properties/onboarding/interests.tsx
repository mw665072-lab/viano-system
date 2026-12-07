"use client"

import { useEffect, useRef, useState, type ComponentType } from 'react'
import { Baby, Briefcase, Car, Check, ChevronRight, Globe, GraduationCap, Landmark, Mountain, Music, PawPrint, Plus, Search, Sparkles, Users, Utensils, Volleyball } from 'lucide-react'
import { onboardingAPI } from '@/lib/api'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { addInterest, interestKey, type Interest, type InterestNode, type InterestSearch } from '@/lib/onboarding'
import { Input } from '@/components/ui/input'
import { Section, Field, Badge, Note, selectClass, inputClass, actionClass } from './fields'

type Style = { icon: ComponentType<{ className?: string }>; color: string; noun: string }
// Category ids come from the backend catalog, so styling is matched on id/label keywords with a neutral fallback.
const STYLES: [RegExp, Style][] = [
    [/heritage|ethnic/i, { icon: Globe, color: 'bg-rose-600', noun: 'culture' }],
    [/sport/i, { icon: Volleyball, color: 'bg-[#E8730A]', noun: 'favorite team' }],
    [/alumni|school|college|universit/i, { icon: GraduationCap, color: 'bg-teal-600', noun: 'school' }],
    [/music/i, { icon: Music, color: 'bg-violet-600', noun: 'artist' }],
    [/food|drink|dining|cuisine/i, { icon: Utensils, color: 'bg-amber-600', noun: 'cuisine' }],
    [/activit|outdoor|hobb|recreation/i, { icon: Mountain, color: 'bg-sky-500', noun: 'activity' }],
    [/\bart|museum|theat/i, { icon: Landmark, color: 'bg-slate-600', noun: 'interest' }],
    [/\bcar|auto|vehicle/i, { icon: Car, color: 'bg-emerald-600', noun: 'brand' }],
    [/pet|animal/i, { icon: PawPrint, color: 'bg-pink-500', noun: 'pet' }],
    [/profession|work|occupation|career|job/i, { icon: Briefcase, color: 'bg-indigo-600', noun: 'occupation' }],
    [/kid|child/i, { icon: Baby, color: 'bg-amber-400', noun: 'ages' }],
    [/family|household/i, { icon: Users, color: 'bg-cyan-600', noun: 'detail' }],
]
const styleFor = (id: string, text: string): Style => STYLES.find(([pattern]) => pattern.test(`${id.replace(/_/g, ' ')} ${text}`))?.[1] ?? { icon: Sparkles, color: 'bg-gray-500', noun: 'interest' }
const chipBase = 'inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed'
const chipOn = `${chipBase} border-[#E8730A] bg-[#E8730A] text-white hover:bg-[#d1670a]`
const chipOff = `${chipBase} border-gray-200 dark:border-white/15 bg-white dark:bg-transparent text-gray-700 dark:text-gray-200 hover:border-gray-400 disabled:opacity-50`
const chipAdd = `${chipBase} border-dashed border-orange-300 dark:border-orange-500/40 text-[#C45F08] dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-500/10`
const VISIBLE_SUGGESTIONS = 3

export function InterestFields({ values, onChange }: { values: Interest[]; onChange: (values: Interest[]) => void }) {
    const taxonomy = useKeyedRequest('interest-taxonomy', onboardingAPI.taxonomy)
    const [open, setOpen] = useState<string | null>(null)
    const nodes = taxonomy.data?.nodes ?? []
    const selected = new Set(values.map(interestKey))
    const full = values.length >= 200
    const select = (node: InterestNode) => onChange(addInterest(values, { category_id: node.category_id, node_id: node.node_id, parent_id: node.parent_id, label: node.label, review_status: 'verified', matchable: node.matchable }))
    const removeAt = (index: number) => onChange(values.filter((_, i) => i !== index))
    const nameOf = (value: Interest) => value.label ?? value.custom_text?.trim() ?? nodes.find(node => node.node_id === value.node_id)?.label ?? value.node_id ?? ''
    const custom = values.filter(value => value.custom_text != null).length

    return <Section icon={<Users />} title="Client interests" description="Tap what applies. Skip anything you don’t know." flush
        badges={<>{values.length > 0 && <Badge tone="orange">{values.length} selected</Badge>}<Badge>Optional</Badge></>}>
        {taxonomy.error ? <p role="alert" className="px-4 sm:px-7 pb-4 text-sm text-red-600">Interest categories could not load. <button type="button" className="underline" onClick={taxonomy.retry}>Retry categories</button></p>
            : !taxonomy.data ? <div role="status" aria-label="Loading interest categories" className="px-4 sm:px-7 pb-4 space-y-3">{[0, 1, 2, 3].map(i => <div key={i} className="h-10 rounded-xl bg-gray-100 dark:bg-white/5 animate-pulse" />)}</div>
            : <div className="divide-y divide-gray-100 dark:divide-white/10 border-t border-gray-100 dark:border-white/10">
                {taxonomy.data.categories.map(category => {
                    const id = category.category_id, style = styleFor(id, category.label), Icon = style.icon
                    const chosen = values.map((value, index) => ({ value, index })).filter(item => item.value.category_id === id)
                    const top = nodes.filter(node => node.category_id === id && node.node_id !== id && node.kind !== 'category' && node.parent_id === id && !selected.has(node.node_id))
                    const shown = top.slice(0, VISIBLE_SUGGESTIONS), more = top.length - shown.length
                    const expanded = open === id
                    return <div key={id}>
                        <div className="flex items-start sm:items-center gap-3 px-3 sm:px-4 py-3">
                            <div className={`w-8 h-8 rounded-lg ${style.color} text-white flex items-center justify-center flex-shrink-0`}><Icon className="w-4 h-4" /></div>
                            <div className="flex-1 min-w-0 flex flex-col md:flex-row md:items-center gap-2 md:gap-3">
                                <span className="md:w-48 lg:w-56 flex-shrink-0 text-sm sm:text-base font-semibold text-gray-900 dark:text-white">{category.label}</span>
                                <div className="flex flex-wrap gap-2 min-w-0">
                                    {chosen.map(({ value, index }) => <button key={interestKey(value)} type="button" aria-pressed="true" title={value.custom_text != null ? 'Custom interest: needs review before event matching. Click to remove.' : 'Click to remove'}
                                        className={value.custom_text != null ? `${chipBase} border-amber-500 bg-amber-500 text-white hover:bg-amber-600` : chipOn} onClick={() => removeAt(index)}>
                                        {nameOf(value)}<Check className="w-3.5 h-3.5" /></button>)}
                                    {shown.map(node => <button key={node.node_id} type="button" aria-pressed="false" disabled={full} className={chipOff} onClick={() => select(node)}>{node.label}</button>)}
                                    {more > 0 && <button type="button" aria-label={`Show ${more} more ${category.label} options`} className={`${chipOff} border-dashed text-gray-500`} onClick={() => setOpen(id)}>+{more}</button>}
                                    <button type="button" className={chipAdd} onClick={() => setOpen(id)}><Plus className="w-3.5 h-3.5" />Add {style.noun}</button>
                                </div>
                            </div>
                            <button type="button" aria-expanded={expanded} aria-label={`${expanded ? 'Hide' : 'Show'} ${category.label} options`} onClick={() => setOpen(expanded ? null : id)}
                                className="p-1.5 mt-1 sm:mt-0 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 dark:hover:bg-white/10 flex-shrink-0"><ChevronRight className={`w-4 h-4 transition-transform ${expanded ? 'rotate-90' : ''}`} /></button>
                        </div>
                        {expanded && <CategoryPanel key={id} categoryId={id} categoryLabel={category.label} noun={style.noun} nodes={nodes} values={values} selected={selected} full={full}
                            onSelect={select} onChange={onChange} />}
                    </div>
                })}
            </div>}
        {custom > 0 && <div className="px-4 sm:px-7 pt-3"><Note>{custom} custom {custom === 1 ? 'interest needs' : 'interests need'} review before event matching (shown in amber).</Note></div>}
    </Section>
}

function CategoryPanel({ categoryId, categoryLabel, noun, nodes, values, selected, full, onSelect, onChange }: {
    categoryId: string; categoryLabel: string; noun: string; nodes: InterestNode[]; values: Interest[]; selected: Set<string>; full: boolean
    onSelect: (node: InterestNode) => void; onChange: (values: Interest[]) => void
}) {
    const [query, setQuery] = useState('')
    const [offset, setOffset] = useState(0)
    const [version, setVersion] = useState(0)
    const [custom, setCustom] = useState('')
    const [parent, setParent] = useState('')
    const [result, setResult] = useState<{ key: string; data?: InterestSearch; error?: boolean } | null>(null)
    const search = useRef<HTMLInputElement>(null)
    const key = `${categoryId}:${query}:${offset}:${version}`
    useEffect(() => { search.current?.focus({ preventScroll: true }) }, [])
    useEffect(() => {
        const controller = new AbortController()
        const timer = setTimeout(() => {
            onboardingAPI.searchInterests(query, categoryId, offset, controller.signal).then(data => {
                if (!controller.signal.aborted) setResult({ key, data })
            }).catch(() => { if (!controller.signal.aborted) setResult({ key, error: true }) })
        }, 250)
        return () => { clearTimeout(timer); controller.abort() }
    }, [categoryId, query, offset, key])
    const current = result?.key === key ? result : null
    const update = (index: number, patch: Partial<Interest>) => onChange(values.map((value, i) => i === index ? { ...value, ...patch } : value))
    const details = values.map((value, index) => ({ value, index })).filter(({ value }) => value.category_id === categoryId && (categoryId === 'alumni_schools' || categoryId === 'pets'))

    return <div className="mx-3 sm:mx-4 mb-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 p-4 space-y-4">
        <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input ref={search} type="search" aria-label={`Search ${categoryLabel}`} className={`${inputClass} pl-9`} value={query} maxLength={200} placeholder={`Search ${categoryLabel.toLowerCase()}…`} onChange={e => { setQuery(e.target.value); setOffset(0) }} />
        </div>
        {!current && <p role="status" className="text-sm text-gray-500">Searching…</p>}
        {current?.error && <p role="alert" className="text-sm text-red-600">Search unavailable. <button type="button" className="underline" onClick={() => setVersion(v => v + 1)}>Retry search</button></p>}
        {current?.data && <>
            <div className="flex flex-wrap gap-2">{current.data.items.map(node => { const on = selected.has(node.node_id); return <button type="button" key={node.node_id} aria-pressed={on} disabled={on || full} className={on ? `${chipOn} disabled:opacity-80` : chipOff} onClick={() => onSelect(node)}>{node.label}{on && <Check className="w-3.5 h-3.5" />}</button> })}</div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                <button type="button" className={`${actionClass} py-1.5 text-xs`} disabled={offset === 0} onClick={() => setOffset(v => Math.max(0, v - 25))}>Previous</button>
                <span>{current.data.total ? `${offset + 1}–${Math.min(offset + 25, current.data.total)} of ${current.data.total}` : 'No matching interests'}</span>
                <button type="button" className={`${actionClass} py-1.5 text-xs`} disabled={offset + 25 >= current.data.total} onClick={() => setOffset(v => v + 25)}>More</button>
            </div>
        </>}
        {details.length > 0 && <div className="space-y-2 border-t border-gray-200 dark:border-white/10 pt-4">{details.map(({ value, index }) => <div key={interestKey(value)} className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] items-end gap-3">
            <p className="text-sm font-medium text-gray-900 dark:text-white pb-2.5">{value.label ?? value.custom_text ?? nodes.find(node => node.node_id === value.node_id)?.label ?? value.node_id}</p>
            {categoryId === 'alumni_schools'
                ? <Field title="School connection"><select className={selectClass} value={value.affiliation ?? ''} onChange={e => update(index, { affiliation: e.target.value as Interest['affiliation'] || null })}><option value="">Not specified</option><option value="alumni">Alumni</option><option value="family">Family</option><option value="fan">Fan</option></select></Field>
                : <Field title="Pet name (optional)"><Input className={inputClass} value={value.pet_name ?? ''} maxLength={100} onChange={e => update(index, { pet_name: e.target.value || null })} /></Field>}
        </div>)}</div>}
        <details className="rounded-xl border border-dashed border-gray-300 dark:border-white/15 bg-white dark:bg-transparent p-3">
            <summary className="text-sm font-medium cursor-pointer text-[#C45F08] dark:text-orange-300">Add an interest that is not listed</summary>
            <div className="grid sm:grid-cols-2 gap-3 mt-3">
                <Field title="Custom interest"><Input className={inputClass} value={custom} maxLength={200} placeholder={`e.g. a ${noun}`} onChange={e => setCustom(e.target.value)} /></Field>
                <Field title="Related interest / category"><select className={selectClass} value={parent || categoryId} onChange={e => setParent(e.target.value)}>{nodes.filter(node => node.category_id === categoryId).map(node => <option key={node.node_id} value={node.node_id}>{node.label}</option>)}</select></Field>
            </div>
            <p className="text-xs text-gray-500 my-3">Custom text is saved as entered. It will not match events until you replace it with a reviewed catalog selection.</p>
            <button type="button" className={actionClass} disabled={!custom.trim() || full} onClick={() => { onChange(addInterest(values, { category_id: categoryId, custom_text: custom, parent_id: parent || categoryId, label: custom, review_status: 'needs_review', matchable: false })); setCustom('') }}>Add custom interest</button>
        </details>
    </div>
}
