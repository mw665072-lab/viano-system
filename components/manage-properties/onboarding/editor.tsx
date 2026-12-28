"use client"

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { listQuery, propertyHref } from '@/lib/properties-view'
import { isTwoSided, PropertyLink } from '../property-link'
import { ApiError, documentAPI, getFriendlyErrorMessage, onboardingAPI } from '@/lib/api'
import { resolvePlanLimitAction, type LimitAction } from '@/lib/property-quota'
import { buildDetailsPatch, buildDraftPatch, formFromReview, hasDraftEdits, inputFields, jobIsActive, label, rebaseDraft, validateDraft, validatePdf, type DraftForm, type DraftReview, type DocumentKind } from '@/lib/onboarding'
import { ArrowLeft, Cpu, FileText, Loader2, Lock, RefreshCw, Trash2 } from 'lucide-react'
import { PlanLimitNotice } from '@/components/billing/plan-limit-notice'
import { IdentityFields, ImprovementFields, SystemFields, Section, Field, Badge, actionClass, primaryClass, selectClass } from './fields'
import { InterestFields } from './interests'
import { JobStatus } from './jobs'
import { NewReport } from './new-report'
import { EditPropertySkeleton } from '@/components/skeletons/pages'
import { OnboardingProgress } from './shell'
import { PendingReplacements } from './replacements'

function errorText(error: unknown): string {
    if (error instanceof ApiError && Array.isArray(error.detail)) return error.detail.map(row => {
        if (row && typeof row === 'object') return [row.field, row.message ?? row.msg].filter(Boolean).join(': ')
        return String(row)
    }).join('\n')
    return getFriendlyErrorMessage(error, 'We could not save this change. Your edits are still on this page.')
}
function detailOf(error: unknown): Record<string, unknown> {
    return error instanceof ApiError && error.detail && typeof error.detail === 'object' && !Array.isArray(error.detail) ? error.detail as Record<string, unknown> : {}
}
function describe(value: unknown): string {
    if (value == null || value === '') return 'Not specified'
    if (Array.isArray(value)) return value.length ? value.map(describe).join('\n\n') : 'None'
    if (typeof value === 'object') return Object.entries(value).filter(([key, val]) => val != null && val !== '' && !key.endsWith('_id') && !['system_key', 'metadata', 'source', 'catalog_version', 'private', 'review_status', 'matchable'].includes(key)).map(([key, val]) => `${label(key)}: ${describe(val)}`).join('; ')
    return String(value)
}

const backClass = 'lg:hidden inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'

/** `editing`: opened for a confirmed property, so the wait and any error look like that page. */
export function OnboardingEditor({ propertyId, editing = false }: { propertyId: string; editing?: boolean }) {
    const list = listQuery(useSearchParams())
    const [result, setResult] = useState<{ review?: DraftReview; error?: unknown } | null>(null)
    const [version, setVersion] = useState(0)
    const [enabling, setEnabling] = useState(false)
    const alive = useRef(true)
    useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
    useEffect(() => {
        let live = true
        onboardingAPI.review(propertyId).then(review => { if (live) setResult({ review }) })
            // A property confirmed in the earlier flow opens for editing with its saved wins.
            .catch(error => detailOf(error).code === 'legacy_confirmed' ? onboardingAPI.enable(propertyId).then(review => { if (live) setResult({ review }) }) : Promise.reject(error))
            .catch(error => { if (live) setResult({ error }) })
        return () => { live = false }
    }, [propertyId, version])
    const legacy = result?.error instanceof ApiError && result.error.status === 409 && String(result.error.detail).includes('Enable the new flow')
    const enable = async () => {
        if (enabling) return
        setEnabling(true)
        try { const review = await onboardingAPI.enable(propertyId); if (alive.current) setResult({ review }) }
        catch (error) { if (alive.current) setResult({ error }) }
        finally { if (alive.current) setEnabling(false) }
    }
    if (result?.review) return <DraftEditor key={propertyId} initial={result.review} />
    if (!result && editing) return <EditPropertySkeleton />
    return <div className="min-h-full bg-[#F8F9FB] dark:bg-[#0f0f0f] p-4 sm:p-6 md:pt-8 md:px-[56px] space-y-5">
        {/* On desktop the shared page header already has the back arrow. */}
        {editing ? <PropertyLink propertyId={propertyId} list={list} className={backClass}><ArrowLeft className="w-4 h-4" />Back to property</PropertyLink>
                        : <Link href="/manage-properties?status=Draft" className={backClass}><ArrowLeft className="w-4 h-4" />Back to saved drafts</Link>}
        <Section icon={<FileText />} title={legacy ? 'Continue reviewing this draft' : editing ? 'Edit property' : 'Property review'}>
            {!result && <div role="status" aria-label="Loading your saved draft" className="space-y-3">{[0, 1, 2].map(i => <div key={i} className="h-11 rounded-xl bg-gray-100 dark:bg-white/5 animate-pulse" />)}</div>}
            {legacy ? <><p className="text-sm text-gray-500">This draft was created with the previous form. Continue to review its saved facts and previous notes in the updated form. No missing installation dates will be inferred.</p><button type="button" className={primaryClass} disabled={enabling} onClick={() => void enable()}>{enabling ? 'Opening review…' : 'Continue with updated review'}</button></> : result?.error ? <><p role="alert" className="text-sm text-red-600">{errorText(result.error)}</p><button type="button" className={actionClass} onClick={() => setVersion(v => v + 1)}>{editing ? 'Try again' : 'Retry loading draft'}</button></> : null}
        </Section>
    </div>
}

function DraftEditor({ initial }: { initial: DraftReview }) {
    const router = useRouter(), list = listQuery(useSearchParams())
    const [review, setReview] = useState(initial), [baseline, setBaseline] = useState(initial)
    const [form, setForm] = useState(() => formFromReview(initial))
    const session = useRef({ form: formFromReview(initial), baseline: initial })
    const [busy, setBusy] = useState(false), busyRef = useRef(false)
    const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState<string | null>(null)
    const [conflict, setConflict] = useState<DraftReview | null>(null)
    const [needsReload, setNeedsReload] = useState(false)
    const [takeover, setTakeover] = useState<{ message: string; allowed: boolean } | null>(null)
    const [limit, setLimit] = useState<LimitAction | null>(null)
    const [files, setFiles] = useState<File[]>([]), [kind, setKind] = useState<DocumentKind>('home_inspection')
    const [deleteId, setDeleteId] = useState<string | null>(null)
    const [uploadKey, setUploadKey] = useState(0)
    const attachInput = useRef<HTMLInputElement>(null)
    const alive = useRef(true), readEpoch = useRef(0), refreshAfter = useRef(false)
    const dirty = hasDraftEdits(form, baseline)
    const propertyId = initial.property_id
    /** Opened after confirming: only what can still change is shown. */
    const editing = !initial.is_draft
    // "Add a new inspection report" links to the last section, which only exists once the property has loaded
    // and moves down as the interests above it load. Stay on it until the user does something.
    useEffect(() => {
        const section = window.location.hash === '#new-report' ? document.getElementById('new-report') : null
        if (!section?.parentElement) return
        const observer = new ResizeObserver(() => section.scrollIntoView({ block: 'start' }))
        const stop = () => observer.disconnect()
        const events = ['wheel', 'touchstart', 'pointerdown', 'keydown']
        observer.observe(section.parentElement)
        events.forEach(name => window.addEventListener(name, stop, { once: true, passive: true }))
        return () => { stop(); events.forEach(name => window.removeEventListener(name, stop)) }
    }, [])
    useEffect(() => { alive.current = true; return () => { alive.current = false; readEpoch.current += 1 } }, [])

    const adopt = useCallback((next: DraftReview, values = formFromReview(next)) => {
        if (!alive.current) return
        session.current = { form: values, baseline: next }
        setReview(next); setBaseline(next); setForm(values); setConflict(null); setNeedsReload(false)
    }, [])
    const change = (patch: Partial<DraftForm>) => {
        const next = { ...session.current.form, ...patch }
        session.current = { ...session.current, form: next }
        setForm(next); setNotice(null)
    }
    const refresh = useCallback(async () => {
        if (busyRef.current) { refreshAfter.current = true; return }
        const epoch = ++readEpoch.current
        try {
            const next = await onboardingAPI.review(propertyId)
            if (!alive.current || epoch !== readEpoch.current) return
            const current = session.current
            if (hasDraftEdits(current.form, current.baseline)) {
                setReview(next)
                setNeedsReload(false)
                if (next.revision !== current.baseline.revision) { setConflict(next); setNeedsReload(false) }
            } else adopt(next)
        } catch (err) { if (alive.current && epoch === readEpoch.current) setError(errorText(err)) }
    }, [propertyId, adopt])

    useEffect(() => {
        if (!dirty) return
        const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
        const navigation = (event: MouseEvent) => {
            const link = (event.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null
            if (link && link.href !== window.location.href && !window.confirm('You have unsaved changes. Leave without saving?')) { event.preventDefault(); event.stopPropagation() }
        }
        window.addEventListener('beforeunload', unload)
        document.addEventListener('click', navigation, true)
        return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', navigation, true) }
    }, [dirty])

    const begin = () => {
        if (busyRef.current) return false
        busyRef.current = true; readEpoch.current += 1
        setBusy(true); setError(null); setNotice(null)
        return true
    }
    const end = () => {
        busyRef.current = false
        if (!alive.current) return
        setBusy(false)
        if (refreshAfter.current) { refreshAfter.current = false; void refresh() }
    }
    const failed = async (err: unknown) => {
        if (!alive.current) return
        setError(errorText(err))
        const detail = detailOf(err)
        if (err instanceof ApiError && err.status === 409 && detail.code === 'stale_revision') {
            setNeedsReload(true)
            try {
                const next = await onboardingAPI.review(propertyId)
                if (alive.current) { setReview(next); setConflict(next); setNeedsReload(false) }
            } catch { /* Keep writes blocked until the current revision can be loaded. */ }
        } else if (err instanceof ApiError && (err.status === 402 || detail.conflict === true)) {
            // Confirmation commits reviewed edits before returning quota/ownership conflicts.
            if (typeof detail.revision === 'number') {
                setNeedsReload(true)
                try { const next = await onboardingAPI.review(propertyId); adopt(next) } catch { /* Keep the local edits visible. */ }
            }
            if (detail.conflict === true) setTakeover({ message: typeof detail.message === 'string' ? detail.message : 'This address is managed by another agent.', allowed: detail.can_override === true })
            if (err.status === 402) { const action = await resolvePlanLimitAction(); if (alive.current) setLimit(action) }
        }
    }
    const persist = async () => {
        const current = session.current
        const problems = validateDraft(current.form)
        if (problems.length) throw new Error(problems.join('\n'))
        if (!hasDraftEdits(current.form, current.baseline)) return current.baseline
        const next = current.baseline.is_draft
            ? await onboardingAPI.save(propertyId, buildDraftPatch(current.form, current.baseline))
            : await onboardingAPI.updateDetails(propertyId, buildDetailsPatch(current.form, current.baseline))
        adopt(next)
        return next
    }
    const save = async (exit = false) => {
        if (conflict || needsReload || !begin()) return
        try { await persist(); if (alive.current) { setNotice('Changes saved.'); if (exit) router.push(editing ? propertyHref(propertyId, list, isTwoSided()) : '/manage-properties') } }
        catch (err) { await failed(err) }
        finally { end() }
    }
    const confirm = async (override = false) => {
        if (conflict || needsReload || !begin()) return
        try {
            const current = session.current, problems = validateDraft(current.form, true)
            if (problems.length) throw new Error(problems.join('\n'))
            const result = await onboardingAPI.confirm(propertyId, { ...buildDraftPatch(current.form, current.baseline), ...(override ? { confirm_conflict: true } : {}) })
            if (!alive.current) return
            setTakeover(null); setLimit(null)
            setNotice(result.warning ?? 'Property confirmed. Reminder processing continues in the background.')
            // Mark confirmed immediately so a failed follow-up read cannot offer another create.
            const { reviewed_systems, improvements, credits, interests, ...identity } = inputFields(current.form)
            adopt({ ...current.baseline, identity, reviewed_systems, improvements, credits, interests, is_draft: false, revision: result.revision ?? current.baseline.revision, process_id: result.process_id })
            const next = await onboardingAPI.review(propertyId)
            adopt(next)
        } catch (err) { await failed(err) }
        finally { end() }
    }
    const upload = async () => {
        if (conflict || needsReload || !files.length || !begin()) return
        try {
            if (review.documents.length + files.length > 12) throw new Error('A property can have at most 12 supporting documents.')
            for (const file of files) { const problem = validatePdf(file); if (problem) throw new Error(problem) }
            await persist()
            for (const file of files) {
                if (!alive.current) break
                await onboardingAPI.upload(file, kind, propertyId)
            }
            if (!alive.current) return
            setFiles([]); setUploadKey(v => v + 1)
            adopt(await onboardingAPI.review(propertyId))
            setNotice('Documents saved. Review the extracted suggestions when ready.')
        } catch (err) { await failed(err); refreshAfter.current = true }
        finally { end() }
    }
    const uploadReports = async (chosen: { file: File; kind: DocumentKind }[]) => {
        if (conflict || needsReload || !begin()) return false
        try {
            for (const { file } of chosen) { const problem = validatePdf(file); if (problem) throw new Error(problem) }
            await persist()
            for (const { file, kind: reportKind } of chosen) await onboardingAPI.upload(file, reportKind, propertyId)
            adopt(await onboardingAPI.review(propertyId))
            return true
        } catch (err) { await failed(err); refreshAfter.current = true; return false }
        finally { end() }
    }
    const buildTimeline = async (documentIds: string[], inspectionDate: string) => {
        if (conflict || needsReload || !begin()) return
        try {
            const saved = await persist()
            adopt(await onboardingAPI.rebuildTimeline(propertyId, saved.revision, documentIds, inspectionDate))
        } catch (err) { await failed(err) }
        finally { end() }
    }
    const retry = async (jobId: string) => {
        if (conflict || needsReload || !begin()) return
        try {
            await persist()
            const next = await onboardingAPI.retryJob(jobId)
            if (alive.current) setReview(previous => ({ ...previous, jobs: [...previous.jobs.map(job => job.job_id === jobId ? { ...job, status: 'retried' as const, retryable: false } : job), next] }))
            if (alive.current) setNotice('Retry started. Progress is tracked below.')
            refreshAfter.current = true
        } catch (err) { await failed(err) }
        finally { end() }
    }
    const removeDocument = async (documentId = deleteId) => {
        if (!documentId || conflict || needsReload || !begin()) return
        try { await persist(); await documentAPI.delete(propertyId, documentId); adopt(await onboardingAPI.review(propertyId)); if (alive.current) setDeleteId(null) }
        catch (err) { await failed(err) }
        finally { end() }
    }
    const activeExtractions = review.jobs.some(job => job.kind === 'extraction' && jobIsActive(job))
    const changedFields = Object.keys(buildDraftPatch(form, baseline)).filter(key => key !== 'expected_revision') as (keyof DraftForm)[]
    const openAttach = () => {
        document.getElementById('supporting-reports')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        attachInput.current?.click()
    }
    const blocked = busy || !!conflict || needsReload
    const status = busy ? 'Saving…' : dirty ? 'Unsaved changes' : review.is_draft ? 'All changes saved' : editing ? 'All changes saved' : 'Property confirmed'
    return <div className="onboarding-editor flex flex-col">
        <div className="onboarding-editor-content flex-1 space-y-5">
            {!editing && <OnboardingProgress step={review.is_draft ? 2 : 3} />}
            <div className="flex flex-wrap items-start lg:items-center justify-between gap-3">
                <div className="min-w-0">
                    {/* On desktop the shared page header shows the back arrow and title, so only the status line stays visible. */}
                    {editing ? <PropertyLink propertyId={propertyId} list={list} className={backClass}><ArrowLeft className="w-4 h-4" />Back to property</PropertyLink>
                        : <Link href="/manage-properties?status=Draft" className={backClass}><ArrowLeft className="w-4 h-4" />Back to properties</Link>}
                    <h1 className="mt-2 lg:sr-only text-2xl sm:text-[28px] font-bold text-gray-900 dark:text-white">{review.is_draft ? 'Review property' : editing ? 'Edit property' : 'Property confirmed'}</h1>
                    <p className="mt-1 lg:mt-0 text-sm text-gray-500 dark:text-gray-400 break-words">{[form.address, form.city, form.state].filter(Boolean).join(', ') || 'New property'}
                        <span className={`ml-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${dirty ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'}`}>{status}</span></p>
                </div>
                <button type="button" className={actionClass} disabled={busy} onClick={() => void refresh()}><RefreshCw className="w-4 h-4" />Check saved state</button>
            </div>
            {notice && <p role="status" className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{notice}</p>}
            {error && <p role="alert" className="rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300 whitespace-pre-wrap">{error}</p>}
            {needsReload && <p role="alert" className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">The saved revision needs to be reloaded before another change. Your edits are kept here. <button type="button" className="underline font-medium" disabled={busy} onClick={() => void refresh()}>Load saved revision</button></p>}
            {conflict && <Section title="This draft changed while you were editing" description="Compare your unsaved sections with the latest saved values before continuing.">
                {changedFields.map(key => <details key={key} className="text-sm rounded-xl bg-gray-50 dark:bg-white/5 p-3"><summary className="cursor-pointer font-medium">{label(key)}</summary><div className="grid sm:grid-cols-2 gap-3 mt-3"><div><h3 className="font-semibold">Your edits</h3><p className="whitespace-pre-wrap break-words max-h-48 overflow-auto">{describe(form[key])}</p></div><div><h3 className="font-semibold">Latest saved</h3><p className="whitespace-pre-wrap break-words max-h-48 overflow-auto">{describe(formFromReview(conflict)[key])}</p></div></div></details>)}
                <div className="flex flex-wrap gap-3"><button type="button" className={actionClass} disabled={busy} onClick={() => { adopt(conflict); setError(null) }}>Use latest saved values</button>{conflict.is_draft && <button type="button" className={actionClass} disabled={busy} onClick={() => { adopt(conflict, rebaseDraft(form, baseline, conflict)); setError(null); setNotice('Your changed sections are kept. Review and save to replace those sections in the latest draft.') }}>Keep my changed sections</button>}</div>
            </Section>}
            {limit && <PlanLimitNotice action={limit} message="Your current plan does not allow confirmation of this property." note="Your reviewed edits are saved. You can return after resolving the plan limit." onPlanChanged={() => { setLimit(null); void refresh() }} />}
            {takeover && <Section title="This property has an existing agent plan"><p className="text-sm">{takeover.message}</p><p className="text-sm text-gray-500">Confirming a newer inspection transfers the property and ends the previous agent’s active plan. Previously scheduled texts may still send.</p><div className="flex flex-wrap gap-3">{takeover.allowed && <button type="button" className={primaryClass} disabled={blocked} onClick={() => void confirm(true)}>Confirm newer inspection & transfer</button>}<button type="button" className={actionClass} onClick={() => setTakeover(null)}>Keep reviewing</button></div></Section>}
            {!review.is_draft && <PendingReplacements propertyId={propertyId} review={review} onResolved={next => adopt(next)} />}
            {!editing && review.jobs.length > 0 && <Section icon={<Cpu />} title={review.is_draft ? 'Document processing' : 'Reminder processing'} description={review.is_draft ? 'Reading the client details from the report. Work continues even if you leave this page; you can also enter them manually.' : 'Viano reads the systems from the reports and plans the reminders in the background. You can leave this page.'}>{review.jobs.filter(job => job.status !== 'retried').map(job => <JobStatus key={job.job_id} job={job} onSettled={() => void refresh()} onRetry={id => void retry(id)} disabled={blocked} />)}</Section>}
            {editing ? <fieldset disabled={busy} className="space-y-5 min-w-0">
                <ImprovementFields form={form} review={review} change={change} />
                <InterestFields values={form.interests} onChange={values => change({ interests: values })} />
                <NewReport review={review} busy={busy || !!conflict || needsReload} onUpload={uploadReports} onBuild={(ids, date) => void buildTimeline(ids, date)}
                    onRetry={id => void retry(id)} onRemove={id => void removeDocument(id)} onSettled={() => void refresh()} />
            </fieldset> : <fieldset disabled={busy} className="space-y-5 min-w-0">
                <fieldset disabled={!review.is_draft} className="space-y-5 min-w-0">
                    <IdentityFields form={form} review={review} change={change} onUploadPdf={review.is_draft && review.documents.length === 0 ? openAttach : undefined} />
                    <ImprovementFields form={form} review={review} change={change} />
                    {/* Systems are read from the reports after confirmation. Drafts whose systems were
                        accepted in the earlier review flow keep them visible so they are never dropped silently. */}
                    {form.reviewed_systems.length > 0 && <SystemFields form={form} review={review} change={change} />}
                    <Section id="supporting-reports" icon={<FileText />} title="Supporting reports" description="Systems and reminders are read from these reports in the background after you confirm. Each PDF may be up to 25 MB and 300 pages; 12 documents per property."
                        badges={review.documents.length > 0 ? <Badge>{review.documents.length} of 12</Badge> : undefined}>
                        {review.documents.map(doc => {
                            const referenced = form.reviewed_systems.some(s => s.source_document_id === doc.document_id) || form.improvements.some(i => i.source_document_id === doc.document_id)
                            const processing = review.jobs.some(job => job.document_id === doc.document_id && jobIsActive(job))
                            return <div key={doc.document_id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 dark:border-white/10 p-3 text-sm">
                                <div className="flex items-center gap-3 min-w-0"><div className="w-9 h-9 rounded-full bg-orange-50 dark:bg-orange-500/15 flex items-center justify-center flex-shrink-0"><FileText className="w-4 h-4 text-[#E8730A]" /></div><div className="min-w-0"><p className="break-all font-medium text-gray-900 dark:text-white">{doc.filename}</p><p className="text-xs text-gray-500">{label(doc.doc_type)} · {processing ? 'Processing…' : referenced ? 'Linked to reviewed facts' : 'Uploaded'}</p></div></div>
                                <button type="button" className={`${actionClass} text-red-600 dark:text-red-400`} disabled={referenced || processing} title={referenced ? 'Remove this document from reviewed facts before deleting it.' : undefined} onClick={() => setDeleteId(doc.document_id)}><Trash2 className="w-4 h-4" />Remove document</button>
                            </div>
                        })}
                        {deleteId && <div role="alert" className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 p-4 space-y-3 text-sm"><p>Remove {review.documents.find(doc => doc.document_id === deleteId)?.filename} from this property?</p><div className="flex gap-3"><button type="button" className={actionClass} onClick={() => void removeDocument()}>Confirm removal</button><button type="button" className={actionClass} onClick={() => setDeleteId(null)}>Cancel</button></div></div>}
                        <div className="grid sm:grid-cols-2 gap-3">
                            <Field title="Supporting report type"><select className={selectClass} value={kind} onChange={e => setKind(e.target.value as DocumentKind)}><option value="home_inspection">Home inspection</option><option value="4point">4-point inspection</option></select></Field>
                            <Field title="Attach PDFs to this property"><input ref={attachInput} key={uploadKey} type="file" accept=".pdf,application/pdf" multiple className="w-full text-sm text-gray-600 dark:text-gray-300 file:mr-3 file:h-11 file:rounded-xl file:border-0 file:bg-orange-50 dark:file:bg-orange-500/15 file:px-4 file:text-sm file:font-medium file:text-[#C45F08] dark:file:text-orange-300" onChange={e => setFiles(Array.from(e.target.files ?? []))} /></Field>
                        </div>
                        <button type="button" className={actionClass} disabled={!files.length || !!conflict || needsReload} onClick={() => void upload()}>Save changes & upload reports</button>
                    </Section>
                </fieldset>
                <InterestFields values={form.interests} onChange={values => change({ interests: values })} />
            </fieldset>}
            {!editing && review.system_preview.length > 0 && <Section title="Saved system preview" description="This reflects saved facts. Save your latest edits to update the preview."><div className="space-y-2">{review.system_preview.map(system => <p key={system.system_key} className="text-sm">{label(system.system_type)} {system.name} · {system.current_age == null ? 'Age unknown' : `Approximately ${Math.round(system.current_age * 10) / 10} years old`}{system.age_anchor_precision === 'year' ? ' · Based on installation year' : ''}</p>)}</div></Section>}
        </div>
        {review.is_draft && review.jobs.some(job => job.kind === 'extraction' && job.status === 'failed') && <div className="onboarding-editor-content !pt-0">
            <div role="alert" className="onboarding-error">
                <p>We couldn&apos;t read this report. Try another PDF, or enter the details manually.</p>
                <div className="flex flex-wrap gap-4 mt-3">
                    {review.jobs.filter(job => job.kind === 'extraction' && job.status === 'failed' && job.retryable).map(job => <button key={job.job_id} type="button" disabled={blocked} aria-disabled={blocked} onClick={() => void retry(job.job_id)}>Try again</button>)}
                    <button type="button" disabled={blocked} aria-disabled={blocked} onClick={() => {
                        const query = new URLSearchParams(window.location.search)
                        query.set('method', 'manual')
                        router.replace(`?${query}`, { scroll: false })
                        document.querySelector<HTMLInputElement>('.onboarding-editor-content input:not([type=checkbox]):not([type=file])')?.focus()
                    }}>Enter manually</button>
                </div>
            </div>
        </div>}
        <div className="onboarding-editor-footer">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <p className="hidden lg:flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400"><Lock className="w-4 h-4 flex-shrink-0" />Interests drive outreach suggestions only. They never affect listings or pricing.</p>
                <span role="status" className="text-sm text-gray-500 dark:text-gray-400 lg:sr-only">{status}</span>
                <div className="flex flex-wrap items-center gap-2 ml-auto">
                    {/* While editing a confirmed property, saving is the main action until nothing is left to save. */}
                    <button type="button" className={editing && dirty ? `${primaryClass} px-6 py-3` : 'rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 disabled:opacity-50'} disabled={blocked || (editing && !dirty)} onClick={() => void save()}>{busy && <Loader2 className="inline w-4 h-4 mr-1 animate-spin" />}{review.is_draft ? 'Save draft' : 'Save changes'}</button>
                    <button type="button" className="rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 disabled:opacity-50" disabled={blocked || (editing && !dirty)} onClick={() => void save(true)}>Save & exit</button>
                    {review.is_draft
                        ? <button type="button" className={`${primaryClass} px-6 py-3`} disabled={blocked || activeExtractions || !!takeover} onClick={() => void confirm()}>{activeExtractions ? 'Waiting for extraction…' : 'Confirm Property'}</button>
                        : !editing ? <Link href="/manage-properties" className={`${primaryClass} px-6 py-3`}>View properties</Link>
                            : !dirty && <PropertyLink propertyId={propertyId} list={list} className={`${primaryClass} px-6 py-3`}>Back to property</PropertyLink>}
                </div>
            </div>
        </div>
    </div>
}
