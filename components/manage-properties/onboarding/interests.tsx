"use client"

import { useEffect, useState } from 'react'
import { onboardingAPI } from '@/lib/api'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { addInterest, interestKey, type Interest, type InterestSearch } from '@/lib/onboarding'
import { Input } from '@/components/ui/input'
import { Section, Field, selectClass, actionClass } from './fields'

export function InterestFields({ values, onChange }: { values: Interest[]; onChange: (values: Interest[]) => void }) {
    const taxonomy = useKeyedRequest('interest-taxonomy', onboardingAPI.taxonomy)
    const [category, setCategory] = useState('sports')
    const [query, setQuery] = useState('')
    const [offset, setOffset] = useState(0)
    const [version, setVersion] = useState(0)
    const [custom, setCustom] = useState('')
    const [parent, setParent] = useState('')
    const [result, setResult] = useState<{ key: string; data?: InterestSearch; error?: boolean } | null>(null)
    const key = `${category}:${query}:${offset}:${version}`
    useEffect(() => {
        const controller = new AbortController()
        const timer = setTimeout(() => {
            onboardingAPI.searchInterests(query, category, offset, controller.signal).then(data => {
                if (!controller.signal.aborted) setResult({ key, data })
            }).catch(() => { if (!controller.signal.aborted) setResult({ key, error: true }) })
        }, 250)
        return () => { clearTimeout(timer); controller.abort() }
    }, [category, query, offset, key])
    const current = result?.key === key ? result : null
    const selected = new Set(values.map(interestKey))
    const nodes = taxonomy.data?.nodes ?? []
    const counts = Object.fromEntries((taxonomy.data?.categories ?? []).map(c => [c.category_id, values.filter(v => v.category_id === c.category_id).length]))
    const update = (index: number, patch: Partial<Interest>) => onChange(values.map((value, i) => i === index ? { ...value, ...patch } : value))
    return <Section title="Client interests" description="Optional. Select only interests the client has shared. Selecting a team, artist or school does not add related tags automatically.">
        <p className="text-sm text-gray-500">{values.length} selected · {values.filter(value => value.custom_text != null).length} custom interests need review before event matching.</p>
        {taxonomy.error ? <p role="alert" className="text-sm text-red-600">Interest categories could not load. <button type="button" className="underline" onClick={taxonomy.retry}>Retry categories</button></p> : <>
            <div className="grid sm:grid-cols-2 gap-3">
                <Field title="Interest category"><select className={selectClass} disabled={!taxonomy.data} value={category} onChange={e => { setCategory(e.target.value); setOffset(0); setParent('') }}>{taxonomy.data?.categories.map(c => <option key={c.category_id} value={c.category_id}>{c.label}{counts[c.category_id] ? ` (${counts[c.category_id]})` : ''}</option>)}</select></Field>
                <Field title="Search interests"><Input type="search" value={query} maxLength={200} placeholder="Search teams, music, hobbies…" onChange={e => { setQuery(e.target.value); setOffset(0) }} /></Field>
            </div>
            {!current && <p role="status" className="text-sm text-gray-500">Searching interests…</p>}
            {current?.error && <p role="alert" className="text-sm text-red-600">Search unavailable. <button type="button" className="underline" onClick={() => setVersion(v => v + 1)}>Retry search</button></p>}
            {current?.data && <>
                <div className="flex flex-wrap gap-2">{current.data.items.map(node => <button type="button" key={node.node_id} aria-pressed={selected.has(node.node_id)} disabled={selected.has(node.node_id) || values.length >= 200} className={`${actionClass} rounded-full ${selected.has(node.node_id) ? 'bg-orange-100 text-orange-900 dark:bg-orange-500/20 dark:text-orange-200' : ''}`} onClick={() => onChange(addInterest(values, { category_id: node.category_id, node_id: node.node_id, parent_id: node.parent_id, label: node.label, review_status: 'verified', matchable: node.matchable }))}>{selected.has(node.node_id) ? '✓ ' : '+ '}{node.label}</button>)}</div>
                <div className="flex items-center gap-3 text-xs text-gray-500"><button type="button" className={actionClass} disabled={offset === 0} onClick={() => setOffset(v => Math.max(0, v - 25))}>Previous results</button><span>{current.data.total ? `${offset + 1}–${Math.min(offset + 25, current.data.total)} of ${current.data.total}` : 'No matching interests'}</span><button type="button" className={actionClass} disabled={offset + 25 >= current.data.total} onClick={() => setOffset(v => v + 25)}>More results</button></div>
            </>}
            <details className="rounded-lg border border-gray-200 dark:border-white/10 p-3"><summary className="text-sm cursor-pointer">Add an interest that is not listed</summary><div className="grid sm:grid-cols-2 gap-3 mt-3">
                <Field title="Custom interest"><Input value={custom} maxLength={200} onChange={e => setCustom(e.target.value)} /></Field>
                <Field title="Related interest / category"><select className={selectClass} value={parent || category} onChange={e => setParent(e.target.value)}>{nodes.filter(node => node.category_id === category).map(node => <option key={node.node_id} value={node.node_id}>{node.label}</option>)}</select></Field>
            </div><p className="text-xs text-gray-500 my-3">Custom text is saved as entered. It will not match events until you replace it with a reviewed catalog selection.</p><button type="button" className={actionClass} disabled={!custom.trim() || !taxonomy.data || values.length >= 200} onClick={() => { onChange(addInterest(values, { category_id: category, custom_text: custom, parent_id: parent || category, label: custom, review_status: 'needs_review', matchable: false })); setCustom('') }}>Add custom interest</button></details>
        </>}
        {values.length > 0 && <div className="space-y-2 border-t border-gray-100 dark:border-white/10 pt-4">{values.map((value, index) => <div key={interestKey(value)} className="flex flex-wrap items-end gap-3 rounded-xl bg-gray-50 dark:bg-white/5 p-3">
            <div className="flex-1 min-w-40"><p className="text-sm font-medium">{value.label ?? value.custom_text ?? nodes.find(node => node.node_id === value.node_id)?.label ?? value.node_id}</p><p className="text-xs text-gray-500">{taxonomy.data?.categories.find(c => c.category_id === value.category_id)?.label ?? value.category_id}{value.custom_text ? ' · Needs review' : ''}</p></div>
            {value.category_id === 'alumni_schools' && <Field title="School connection"><select className={selectClass} value={value.affiliation ?? ''} onChange={e => update(index, { affiliation: e.target.value as Interest['affiliation'] || null })}><option value="">Not specified</option><option value="alumni">Alumni</option><option value="family">Family</option><option value="fan">Fan</option></select></Field>}
            {value.category_id === 'pets' && <Field title="Pet name (optional)"><Input value={value.pet_name ?? ''} maxLength={100} onChange={e => update(index, { pet_name: e.target.value || null })} /></Field>}
            <button type="button" className={`${actionClass} text-red-600`} aria-label={`Remove ${value.label ?? value.custom_text ?? value.node_id}`} onClick={() => onChange(values.filter((_, i) => i !== index))}>Remove</button>
        </div>)}</div>}
    </Section>
}
