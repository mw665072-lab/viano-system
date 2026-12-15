"use client"

import { useEffect, useRef, useState, type DragEvent } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertCircle, Check, FileText, FileUp, Loader2, PenLine, Trash2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ApiError, onboardingAPI, getFriendlyErrorMessage } from '@/lib/api'
import { OnboardingProgress, radioKeys, useAddPropertyUsage } from './shell'
import { resolvePlanLimitAction, type LimitAction } from '@/lib/property-quota'
import { validatePdf, type DocumentKind } from '@/lib/onboarding'
import { PlanLimitNotice } from '@/components/billing/plan-limit-notice'

type Flow = 'pdf' | 'bulk' | 'manual'
interface SelectedFile { id: number; file: File; kind: DocumentKind; checked: boolean }
interface UploadRow { name: string; propertyId?: string; jobId?: string; error?: string }

const KIND_LABEL: Record<DocumentKind, string> = { home_inspection: 'Home Inspection', '4point': '4-Point Inspection' }
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
const pdfsFrom = (list: FileList | null | undefined) => Array.from(list ?? []).filter(file => file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf')
const primaryButton = 'onboarding-primary'

export function OnboardingStart() {
    const router = useRouter()
    const { quota, full, brokerageFull, firstHome, limit: propertyLimit, plan } = useAddPropertyUsage()
    const params = useSearchParams()
    const flow: Flow = params.get('method') === 'bulk' ? 'bulk' : params.get('method') === 'manual' ? 'manual' : 'pdf'
    const pdfKind: DocumentKind = params.get('type') === '4point' ? '4point' : 'home_inspection'
    const setChoice = (method: Flow, kind: DocumentKind) => {
        const query = new URLSearchParams(params.toString())
        query.set('method', method); query.set('type', kind === '4point' ? '4point' : 'home')
        router.push(`?${query}`, { scroll: false })
    }
    const draftHref = (id: string) => { const query = new URLSearchParams(params.toString()); query.set('draft', id); query.set('method', flow); query.set('type', pdfKind === '4point' ? '4point' : 'home'); return `/manage-properties/add-properties?${query}` }
    const setPdfKind = (kind: DocumentKind) => setChoice(flow, kind)
    useEffect(() => {
        if (params.get('method') === flow && params.get('type') === (pdfKind === '4point' ? '4point' : 'home')) return
        const query = new URLSearchParams(params.toString())
        query.set('method', flow); query.set('type', pdfKind === '4point' ? '4point' : 'home')
        router.replace(`?${query}`, { scroll: false })
    }, [params, flow, pdfKind, router])
    const [pdfFile, setPdfFile] = useState<File | null>(null)
    const [selected, setSelected] = useState<SelectedFile[]>([])
    const [dragging, setDragging] = useState(false)
    const [busy, setBusy] = useState(false)
    const [progress, setProgress] = useState('')
    const [rows, setRows] = useState<UploadRow[]>([])
    const [uploadFailed, setUploadFailed] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [limit, setLimit] = useState<LimitAction | null>(null)
    const lock = useRef(false), alive = useRef(true), nextId = useRef(0)
    const pdfInput = useRef<HTMLInputElement>(null), bulkInput = useRef<HTMLInputElement>(null)
    useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
    useEffect(() => {
        if (!busy) return
        const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
        window.addEventListener('beforeunload', unload)
        return () => window.removeEventListener('beforeunload', unload)
    }, [busy])

    const explain = async (err: unknown) => {
        if (!alive.current) return
        setError(getFriendlyErrorMessage(err, 'Could not create this draft. Please try again.'))
        if (err instanceof ApiError && err.status === 402) {
            const action = await resolvePlanLimitAction()
            if (alive.current) setLimit(action)
            await quota.refresh()
        }
    }
    const blocked = full || brokerageFull || busy || quota.isLoading || !!quota.error || !!quota.blocker || quota.slots < 1

    // ---- Single PDF ----
    const choosePdf = (file: File | undefined) => {
        if (!file) return
        const bad = validatePdf(file)
        setError(bad); setUploadFailed(false)
        setPdfFile(bad ? null : file)
    }
    const uploadPdf = async () => {
        if (lock.current || !pdfFile || blocked) return
        lock.current = true; setBusy(true); setError(null); setProgress('Uploading report…')
        try {
            const result = await onboardingAPI.upload(pdfFile, pdfKind)
            if (alive.current) router.push(draftHref(result.property_id))
        } catch (err) { setUploadFailed(true); await explain(err) }
        finally { lock.current = false; if (alive.current) { setBusy(false); setProgress(''); await quota.refresh() } }
    }

    // ---- Bulk ----
    const addFiles = (files: File[]) => {
        const bad = files.map(file => validatePdf(file)).find(Boolean)
        setError(bad ?? null)
        const valid = files.filter(file => !validatePdf(file))
        setSelected(current => [...current, ...valid.map(file => ({ id: nextId.current++, file, kind: 'home_inspection' as DocumentKind, checked: true }))])
    }
    const checked = selected.filter(item => item.checked)
    const allChecked = selected.length > 0 && checked.length === selected.length
    const setAll = (value: boolean) => setSelected(current => current.map(item => ({ ...item, checked: value })))
    const update = (id: number, patch: Partial<SelectedFile>) => setSelected(current => current.map(item => item.id === id ? { ...item, ...patch } : item))
    const remove = (ids: number[]) => setSelected(current => current.filter(item => !ids.includes(item.id)))
    const uploadSelected = async () => {
        if (lock.current || blocked || !checked.length) return
        if (checked.length > quota.slots) { setError(`You have ${plural(quota.slots, 'upload slot', 'upload slots')} available. Select fewer files or review your saved drafts.`); return }
        const batch = [...checked]
        lock.current = true; setBusy(true); setError(null)
        const completed: UploadRow[] = []
        try {
            for (const [index, item] of batch.entries()) {
                if (!alive.current) break
                setProgress(`Uploading ${index + 1} of ${batch.length}…`)
                try {
                    const result = await onboardingAPI.upload(item.file, item.kind)
                    completed.push({ name: item.file.name, propertyId: result.property_id, jobId: result.job_id })
                    if (alive.current) { remove([item.id]); setRows(current => [...current, completed[completed.length - 1]]) }
                } catch (err) {
                    completed.push({ name: item.file.name, error: getFriendlyErrorMessage(err, 'Upload could not be confirmed. Check your drafts before uploading again.') })
                    if (alive.current) setRows(current => [...current, completed[completed.length - 1]])
                    await explain(err)
                    // A quota change or uncertain transport outcome needs a review before more creates;
                    // the remaining files stay selected so they can be retried.
                    break
                }
            }
        } finally {
            lock.current = false
            if (alive.current) { setBusy(false); setProgress(''); await quota.refresh() }
        }
    }

    // ---- Manual ----
    const manual = async () => {
        if (lock.current || blocked) return
        lock.current = true; setBusy(true); setError(null)
        try {
            const review = await onboardingAPI.create()
            if (alive.current) router.push(draftHref(review.property_id))
        } catch (err) { await explain(err) }
        finally { lock.current = false; if (alive.current) setBusy(false) }
    }

    const drop = (event: DragEvent, single: boolean) => {
        event.preventDefault(); setDragging(false)
        if (busy || blocked) return
        const files = pdfsFrom(event.dataTransfer.files)
        if (!files.length) { setError('Choose a PDF document.'); return }
        if (single) choosePdf(files[0]); else addFiles(files)
    }
    const dropProps = (single: boolean) => ({
        onDragOver: (event: DragEvent) => { event.preventDefault(); if (!blocked) setDragging(true) },
        onDragLeave: () => setDragging(false),
        onDrop: (event: DragEvent) => drop(event, single),
    })
    const switchFlow = (next: Flow) => { if (!busy) { setChoice(next, pdfKind); setError(null); setUploadFailed(false) } }

    const methods = [
        { value: 'pdf' as const, label: 'Upload inspection PDF', Icon: FileUp, description: 'We read the report and fill in the client, address and systems for you to review.' },
        { value: 'bulk' as const, label: 'Bulk upload', Icon: Upload, description: 'Add several properties at once and review them together.' },
        { value: 'manual' as const, label: 'Enter manually', Icon: PenLine, description: 'Start a saved draft and fill in details yourself. Attach documents later.' },
    ]
    const dropZone = (single: boolean, onClick: () => void, title: string, hint: string) => (
        <button type="button" onClick={onClick} disabled={blocked} aria-disabled={blocked} {...dropProps(single)} className={`onboarding-drop ${dragging ? 'is-dragging' : ''}`}>
            <span className="upload-icon"><Upload size={26} /></span>
            <strong className="desktop-copy">{dragging ? 'Drop to upload' : title}</strong>
            <strong className="mobile-copy">{single ? 'Choose the inspection PDF' : 'Choose inspection PDFs'}</strong>
            <span className="desktop-copy browse-link">or browse your files</span>
            <span className="upload-hint">{hint}</span>
            {blocked && !busy && <span className="upload-hint">{quota.isLoading ? 'Checking available slots…' : quota.error ? 'Check your quota to continue.' : 'No upload slots available.'}</span>}
            {single && error && !uploadFailed && <span className="onboarding-error" role="status" aria-live="polite">{error}</span>}
        </button>
    )
    const busyLabel = (label: string) => <span className="flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{label}</span>

    return <div className="onboarding-shell">
        {firstHome && <div className="onboarding-welcome"><h1>Add your first home</h1><p>Upload a past client&apos;s inspection report and we&apos;ll set everything up.</p><Link href="/dashboard">Skip for now</Link></div>}
        <OnboardingProgress step={1} />
        {/* Upload slots */}
        {quota.isLoading && <div className="h-[72px] rounded-xl bg-track animate-pulse" role="status" aria-label="Checking available property slots" />}
        {quota.error && <div role="alert" className="p-4 rounded-xl border bg-chip-red border-danger-ink/20 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-danger-ink flex-shrink-0" />
            <p className="flex-1 text-sm text-danger-ink">{quota.error}</p>
            <button type="button" onClick={() => void quota.refresh()} className="text-xs font-semibold text-danger-ink underline underline-offset-2">Retry quota check</button>
        </div>}
        {brokerageFull ? <div role="alert" className="rounded-2xl border border-danger-ink/20 bg-chip-red p-4 text-sm text-danger-ink">Your brokerage property allocation is full. Ask your broker for a larger allocation.</div> : (quota.blocker || limit || full) && <PlanLimitNotice
            action={quota.blocker?.action ?? limit ?? 'upgrade'}
            buttonLabel={full && !quota.quota?.billing_lock ? 'Upgrade plan' : undefined}
            message={full && !quota.quota?.billing_lock && plan ? `You've used all ${propertyLimit} properties on ${plan}. Upgrade to add more.` : quota.blocker?.message ?? 'Your plan needs attention before another property can be added.'}
            onPlanChanged={() => { setLimit(null); void quota.refresh() }} />}
        {!!quota.quota?.pending_drafts && <p className="onboarding-muted">Saved drafts reserve slots · <Link href="/manage-properties?status=Draft">Review {plural(quota.quota.pending_drafts, 'saved draft', 'saved drafts')}</Link></p>}
        <section aria-labelledby="method-heading">
            <h2 id="method-heading" className="method-heading">How do you want to add this property?</h2>
            <div className="onboarding-methods" role="radiogroup" aria-labelledby="method-heading" onKeyDown={radioKeys}>
                {methods.map(({value, label, Icon, description}) => <button key={value} type="button" role="radio" aria-checked={flow === value} tabIndex={flow === value ? 0 : -1} disabled={blocked} aria-disabled={blocked} onClick={() => switchFlow(value)} className="onboarding-method">
                    <span className="method-icon"><Icon size={22} /></span><span className="method-dot" />
                    <span className="method-content"><span className="method-title">{label}{value === 'pdf' && <span className="recommended">Recommended</span>}</span><span className="method-description" title={description}>{description}</span></span>
                </button>)}
            </div>
        </section>
        <div className="onboarding-card">
        {flow !== 'pdf' && error && <p role="alert" className="onboarding-error">{error}</p>}
        {flow === 'pdf' && <div className="space-y-6">
            <div><h3 id="report-type" className="report-label">REPORT TYPE</h3>
                <div className="onboarding-types" role="radiogroup" aria-labelledby="report-type" onKeyDown={radioKeys}>
                    {(['4point', 'home_inspection'] as DocumentKind[]).map(kind => <button key={kind} type="button" role="radio" aria-checked={pdfKind === kind} tabIndex={pdfKind === kind ? 0 : -1} disabled={blocked} aria-disabled={blocked} onClick={() => setPdfKind(kind)}>{KIND_LABEL[kind]}</button>)}
                </div>
            </div>
            <input ref={pdfInput} aria-label="PDF reports" type="file" accept=".pdf,application/pdf" className="hidden" disabled={blocked}
                onChange={event => { choosePdf(event.target.files?.[0]); event.target.value = '' }} />
            {!pdfFile ? dropZone(true, () => pdfInput.current?.click(), `Drop the ${pdfKind === '4point' ? '4-point' : 'home inspection'} PDF here`, 'Nonempty PDFs up to 25 MB · You can attach a second report during review') : <div className="onboarding-file" aria-live="polite">
                <div className="file-row"><FileText size={32} /><div className="min-w-0 flex-1"><p className="truncate font-semibold" title={pdfFile.name}>{pdfFile.name}</p><p className="onboarding-muted">{(pdfFile.size / 1024 / 1024).toFixed(2)} MB</p></div><button type="button" aria-label="Remove selected PDF" onClick={() => { setPdfFile(null); setError(null); setUploadFailed(false) }} disabled={busy}>Remove</button></div>
                {busy && <><progress aria-label="Uploading report" /><p role="status">{progress}</p></>}
            </div>}
            {uploadFailed && <div className="onboarding-error" role="alert"><p>We couldn&apos;t read this report. Try another PDF, or enter the details manually.</p><p>{error}</p><div className="flex gap-4 mt-3"><button type="button" disabled={blocked} onClick={() => void uploadPdf()}>Try again</button><button type="button" disabled={blocked} onClick={() => switchFlow('manual')}>Enter manually</button></div></div>}
        </div>}

        {flow === 'bulk' && <div className="space-y-5">
            <input ref={bulkInput} aria-label="PDF reports" type="file" accept=".pdf,application/pdf" multiple className="hidden" disabled={busy || blocked}
                onChange={event => { addFiles(Array.from(event.target.files ?? [])); event.target.value = '' }} />
            {dropZone(false, () => bulkInput.current?.click(), 'Click to Upload Multiple PDFs', quota.slots > 0 ? `Up to ${plural(quota.slots, 'property', 'properties')} right now` : 'Nonempty PDFs up to 25 MB')}

            {selected.length > 0 && <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-control-hover border border-surface-border px-4 py-3">
                    <div className="flex items-center gap-3 text-sm">
                        <button type="button" onClick={() => setAll(!allChecked)} disabled={busy} className="font-medium text-primary-strong hover:underline disabled:opacity-50">{allChecked ? 'Deselect All' : 'Select All'}</button>
                        <span className="text-ink-muted"><b className="text-ink">{checked.length}</b> of {selected.length} selected</span>
                    </div>
                    <div className="grid grid-cols-2 sm:flex gap-2">
                        <Button type="button" variant="outline" size="sm" disabled={busy || !checked.length} onClick={() => remove(checked.map(item => item.id))}
                            className="rounded-full text-danger-ink border-danger-ink/20 hover:bg-chip-red"><Trash2 className="w-4 h-4 mr-1" />Remove Selected</Button>
                        <Button type="button" size="sm" disabled={blocked || !checked.length || checked.length > quota.slots} onClick={() => void uploadSelected()}
                            className="rounded-full bg-primary hover:bg-primary-hover text-primary-foreground">{busy ? busyLabel(progress || 'Uploading…') : <><Check className="w-4 h-4 mr-1" />Confirm Selected ({checked.length})</>}</Button>
                    </div>
                </div>
                {checked.length > quota.slots && <p className="p-3 bg-chip-amber border border-selected-border rounded-lg text-xs text-chip-amber-ink">
                    You selected {plural(checked.length, 'file', 'files')} but can upload {quota.slots} right now. Deselect or remove {plural(checked.length - quota.slots, 'file', 'files')} to continue.</p>}
                <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h4 className="text-sm font-semibold text-ink">Selected Files ({selected.length})</h4>
                        <Button type="button" variant="outline" size="sm" disabled={busy || blocked} onClick={() => bulkInput.current?.click()} className="rounded-full"><Upload className="w-4 h-4 mr-1" />Upload More Files</Button>
                    </div>
                    <div className="space-y-2">
                        {selected.map(item => <div key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 p-3 bg-surface rounded-xl border border-surface-border">
                            <input type="checkbox" aria-label={`Select ${item.file.name}`} checked={item.checked} disabled={busy} onChange={event => update(item.id, { checked: event.target.checked })} className="h-4 w-4 accent-primary" />
                            <div className="hidden sm:flex w-9 h-9 rounded-full bg-primary-tint items-center justify-center flex-shrink-0"><FileText className="w-4 h-4 text-primary-strong" /></div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-ink truncate">{item.file.name}</p>
                                <p className="text-xs text-ink-muted">{(item.file.size / 1024 / 1024).toFixed(2)} MB</p>
                            </div>
                            <select aria-label={`Report type for ${item.file.name}`} value={item.kind} disabled={busy} onChange={event => update(item.id, { kind: event.target.value as DocumentKind })}
                                className="col-start-2 row-start-2 sm:col-auto sm:row-auto justify-self-start -ml-2 sm:ml-0 h-8 px-2 rounded-lg border-0 bg-transparent text-xs font-medium text-primary-strong focus:outline-none focus:ring-1 focus:ring-primary">
                                <option value="home_inspection">Home Inspection</option>
                                <option value="4point">4-point Inspection</option>
                            </select>
                            <button type="button" aria-label={`Remove ${item.file.name}`} onClick={() => remove([item.id])} disabled={busy} className="col-start-3 row-start-1 sm:col-auto sm:row-auto p-1 text-gray-400 hover:text-danger-ink disabled:opacity-50"><X className="w-4 h-4" /></button>
                        </div>)}
                    </div>
                </div>
            </>}
            <p className="text-xs text-ink-muted text-center">Each PDF creates its own saved draft. Nonempty PDFs up to 25 MB.</p>
        </div>}

        {flow === 'manual' && <div className="space-y-6">
            <div className="text-center">
                <div className="w-16 h-16 bg-primary-tint rounded-full flex items-center justify-center mx-auto mb-4"><PenLine className="w-8 h-8 text-primary-strong" /></div>
                <h3 className="text-lg font-semibold text-ink mb-2">Enter Property Manually</h3>
                <p className="text-sm text-ink-muted max-w-md mx-auto">We&apos;ll create a saved draft, then you can add the client, address, systems, improvements and interests. Documents can be attached later.</p>
            </div>
        </div>}

        {rows.length > 0 && <div className="rounded-2xl border border-surface-border bg-surface p-4 md:p-6 space-y-3">
            <div>
                <h4 className="text-sm font-semibold text-ink">Uploaded properties</h4>
                <p className="text-xs text-ink-muted">Each upload has its own saved draft. Review and confirm properties individually.</p>
            </div>
            {rows.map((row, index) => <div key={row.propertyId ?? `${row.name}-${index}`} className="flex flex-wrap items-center justify-between gap-3 border-t border-surface-border pt-3 text-sm">
                <div className="min-w-0 flex items-center gap-3">
                    {row.error ? <AlertCircle className="w-5 h-5 text-danger-ink flex-shrink-0" /> : <Check className="w-5 h-5 text-success flex-shrink-0" />}
                    <div className="min-w-0"><p className="font-medium break-all text-ink">{row.name}</p>
                        {row.error ? <p className="text-xs text-danger-ink">{row.error}</p> : <p className="text-xs text-ink-muted">Saved · extraction continues in the background</p>}</div>
                </div>
                {row.propertyId && <Link href={draftHref(row.propertyId)} className="rounded-full border border-control-border px-4 py-1.5 text-xs font-semibold text-ink  hover:bg-control-hover">Review property</Link>}
            </div>)}
        </div>}
        <div className="onboarding-footer">
            {!firstHome && <Link className="onboarding-cancel" href="/manage-properties">Cancel</Link>}
            <div className="onboarding-actions">
                {flow === 'pdf' && <Button type="button" onClick={() => void uploadPdf()} disabled={!pdfFile || blocked} aria-disabled={!pdfFile || blocked} className={primaryButton}>{busy ? busyLabel('Extracting…') : brokerageFull ? 'Extract details — no slots available' : !pdfFile ? 'Extract details — add a PDF first' : blocked ? 'Extract details — no slots available' : 'Extract details'}</Button>}
                {flow === 'manual' && <Button type="button" onClick={() => void manual()} disabled={blocked} aria-disabled={blocked} className={primaryButton}>{busy ? busyLabel('Creating draft…') : blocked ? 'Start a manual draft — unavailable' : 'Start a manual draft'}</Button>}
                {flow === 'bulk' && <Button type="button" onClick={() => void uploadSelected()} disabled={blocked || !checked.length || checked.length > quota.slots} aria-disabled={blocked || !checked.length || checked.length > quota.slots} className={primaryButton}>{busy ? busyLabel(progress) : !checked.length ? 'Confirm selected — add PDFs first' : `Confirm selected (${checked.length})`}</Button>}
            </div>
        </div>
        </div>
    </div>
}
