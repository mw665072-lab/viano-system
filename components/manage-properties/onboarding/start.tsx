"use client"

import { useEffect, useRef, useState, type DragEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, Check, Eye, FileText, FileUp, Loader2, PenLine, Trash2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ApiError, onboardingAPI, getFriendlyErrorMessage } from '@/lib/api'
import { useUploadQuota } from '@/lib/use-upload-quota'
import { resolvePlanLimitAction, type LimitAction } from '@/lib/property-quota'
import { validatePdf, type DocumentKind } from '@/lib/onboarding'
import { PlanLimitNotice } from '@/components/billing/plan-limit-notice'

type Flow = 'pdf' | 'bulk' | 'manual'
interface SelectedFile { id: number; file: File; kind: DocumentKind; checked: boolean }
interface UploadRow { name: string; propertyId?: string; jobId?: string; error?: string }

const KIND_LABEL: Record<DocumentKind, string> = { home_inspection: 'Home Inspection', '4point': '4-Point Inspection' }
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
const draftHref = (id: string) => `/manage-properties/add-properties?draft=${encodeURIComponent(id)}`
const pdfsFrom = (list: FileList | null | undefined) => Array.from(list ?? []).filter(file => file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf')
const primaryButton = 'w-full h-[48px] rounded-full bg-[#E8730A] hover:bg-[#d1670a] text-white text-sm font-medium transition-all duration-300 disabled:opacity-50'

export function OnboardingStart() {
    const router = useRouter()
    const quota = useUploadQuota()
    const [flow, setFlow] = useState<Flow>('pdf')
    const [pdfFile, setPdfFile] = useState<File | null>(null)
    const [pdfKind, setPdfKind] = useState<DocumentKind>('home_inspection')
    const [selected, setSelected] = useState<SelectedFile[]>([])
    const [dragging, setDragging] = useState(false)
    const [busy, setBusy] = useState(false)
    const [progress, setProgress] = useState('')
    const [rows, setRows] = useState<UploadRow[]>([])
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
    const blocked = busy || quota.isLoading || !!quota.error || !!quota.blocker || quota.slots < 1

    // ---- Single PDF ----
    const choosePdf = (file: File | undefined) => {
        if (!file) return
        const bad = validatePdf(file)
        setError(bad)
        setPdfFile(bad ? null : file)
    }
    const uploadPdf = async () => {
        if (lock.current || !pdfFile) return
        lock.current = true; setBusy(true); setError(null); setProgress('Uploading report…')
        try {
            const result = await onboardingAPI.upload(pdfFile, pdfKind)
            if (alive.current) router.push(draftHref(result.property_id))
        } catch (err) { await explain(err) }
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
        if (lock.current || !checked.length) return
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
        if (lock.current) return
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
    const switchFlow = (next: Flow) => { if (!busy) { setFlow(next); setError(null) } }

    const tab = (value: Flow, label: string, Icon: typeof FileUp) => (
        <button type="button" role="tab" aria-selected={flow === value} onClick={() => switchFlow(value)} disabled={busy && flow !== value}
            className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-2 sm:px-4 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-all disabled:opacity-50 ${flow === value
                ? 'bg-white dark:bg-[#1a1a1a] text-[#E8730A] shadow-sm'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}>
            <Icon className="w-4 h-4 flex-shrink-0" />{label}
        </button>
    )
    const dropZone = (single: boolean, onClick: () => void, title: string, hint: string) => (
        <button type="button" onClick={onClick} disabled={busy || blocked} {...dropProps(single)}
            className={`w-full h-[160px] sm:h-[200px] px-4 text-center rounded-[16px] border-2 border-dashed transition-colors flex flex-col items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed ${dragging
                ? 'border-[#E8730A] bg-[#E8730A]/5'
                : 'border-[#E8730A] dark:border-white/15 bg-white dark:bg-white/5 hover:bg-[#F8FAFC] dark:hover:bg-white/10'}`}>
            <Upload className="w-10 h-10 text-[#E8730A]" />
            <span className="text-base font-medium text-[#E8730A]">{title}</span>
            <span className="text-xs text-[#9CA3AF]">{hint}</span>
        </button>
    )
    const busyLabel = (label: string) => <span className="flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />{label}</span>

    return <div className="w-full p-4 sm:p-6 md:pt-[41px] md:px-[56px] space-y-5 sm:space-y-6">
        <div role="tablist" className="flex gap-1 sm:gap-2 bg-gray-100 dark:bg-white/10 p-1 rounded-xl w-full sm:max-w-lg">
            {tab('pdf', 'Upload PDF', FileUp)}
            {tab('bulk', 'Bulk Upload', Upload)}
            {tab('manual', 'Manual Entry', Eye)}
        </div>

        {/* Upload slots */}
        {quota.isLoading && <div className="h-[72px] rounded-xl bg-gray-100 dark:bg-white/5 animate-pulse" role="status" aria-label="Checking available property slots" />}
        {quota.error && <div role="alert" className="p-4 rounded-xl border bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0" />
            <p className="flex-1 text-sm text-red-700 dark:text-red-400">{quota.error}</p>
            <button type="button" onClick={() => void quota.refresh()} className="text-xs font-semibold text-red-700 dark:text-red-400 underline underline-offset-2">Retry quota check</button>
        </div>}
        {(quota.blocker || limit) && <PlanLimitNotice action={quota.blocker?.action ?? limit!} message={quota.blocker?.message ?? 'Your plan needs attention before another property can be added.'} onPlanChanged={() => { setLimit(null); void quota.refresh() }} />}
        {!quota.isLoading && !quota.error && !quota.blocker && quota.quota && <div className="p-4 rounded-xl bg-[#E8730A]/10 dark:bg-[#E8730A]/15 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white dark:bg-white/10 border border-[#E8730A]/20 flex items-center justify-center flex-shrink-0">
                    <FileText className="w-5 h-5 text-[#6E6355] dark:text-gray-300" />
                </div>
                <div>
                    <p className="text-sm font-semibold text-[#1F1F1F] dark:text-white">You can upload {plural(quota.slots, 'more property', 'more properties')}</p>
                    {(quota.quota.pending_drafts ?? 0) > 0 && <p className="text-xs text-[#6E6355] dark:text-gray-400">Saved drafts reserve slots · <Link href="/manage-properties?status=Draft" className="underline underline-offset-2">Review {plural(quota.quota.pending_drafts ?? 0, 'saved draft', 'saved drafts')}</Link></p>}
                </div>
            </div>
            {typeof quota.quota.current_count === 'number' && <span className="rounded-full bg-[#E8730A]/20 px-3 py-1.5 text-xs font-semibold text-[#9A4A05] dark:text-orange-300">{plural(quota.quota.current_count, 'Property', 'Properties')} Uploaded</span>}
        </div>}

        {error && <div role="alert" className="p-4 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-lg flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
            <p className="text-red-700 dark:text-red-400 text-sm">{error}</p>
            <button type="button" aria-label="Dismiss error" onClick={() => setError(null)} className="ml-auto text-red-600 hover:text-red-800"><X className="w-4 h-4" /></button>
        </div>}

        {flow === 'pdf' && <div className="space-y-6">
            <div className="text-center">
                <div className="w-16 h-16 bg-[#E8730A]/10 rounded-full flex items-center justify-center mx-auto mb-4"><FileUp className="w-8 h-8 text-[#E8730A]" /></div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Upload Property Document</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">Select the document type and upload a PDF. We&apos;ll extract the property details for you to review.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
                {(['4point', 'home_inspection'] as DocumentKind[]).map(kind => <button key={kind} type="button" onClick={() => setPdfKind(kind)} disabled={busy} aria-pressed={pdfKind === kind}
                    className={`py-3 px-2 sm:px-4 rounded-xl border-2 text-xs sm:text-sm font-medium transition-all ${pdfKind === kind
                        ? 'border-[#E8730A] bg-[#E8730A]/10 text-[#E8730A]'
                        : 'border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:border-gray-300'}`}>{KIND_LABEL[kind]}</button>)}
            </div>
            <input ref={pdfInput} aria-label="PDF reports" type="file" accept=".pdf,application/pdf" className="hidden" disabled={busy || blocked}
                onChange={event => { choosePdf(event.target.files?.[0]); event.target.value = '' }} />
            {!pdfFile ? dropZone(true, () => pdfInput.current?.click(), 'Click to Upload PDF', `${KIND_LABEL[pdfKind]} report · drag & drop or click to browse`)
                : <div className="w-full rounded-[16px] border-2 border-[#10B981] bg-[#F0FDF4] dark:bg-emerald-500/10 p-4 pr-10 sm:p-6 sm:pr-12 relative">
                    <button type="button" aria-label="Remove selected PDF" onClick={() => setPdfFile(null)} disabled={busy} className="absolute top-3 right-3 text-red-500 hover:text-red-700 disabled:opacity-50"><X className="w-5 h-5" /></button>
                    <div className="flex items-center gap-4">
                        <FileText className="w-10 h-10 text-[#10B981]" />
                        <div className="min-w-0"><p className="text-sm font-medium text-[#10B981] break-all">{pdfFile.name}</p><p className="text-xs text-gray-500 dark:text-gray-400">{(pdfFile.size / 1024 / 1024).toFixed(2)} MB · {KIND_LABEL[pdfKind]}</p></div>
                    </div>
                </div>}
            <p className="text-xs text-gray-500 dark:text-gray-400 text-center">Up to 25 MB and 300 pages per PDF. Encrypted PDFs are not supported. You can attach a second report to the same home during review.</p>
            <Button type="button" onClick={() => void uploadPdf()} disabled={!pdfFile || blocked} className={primaryButton}>{busy ? busyLabel(progress || 'Uploading…') : 'Extract Data'}</Button>
        </div>}

        {flow === 'bulk' && <div className="space-y-5">
            <input ref={bulkInput} aria-label="PDF reports" type="file" accept=".pdf,application/pdf" multiple className="hidden" disabled={busy || blocked}
                onChange={event => { addFiles(Array.from(event.target.files ?? [])); event.target.value = '' }} />
            {dropZone(false, () => bulkInput.current?.click(), 'Click to Upload Multiple PDFs', quota.slots > 0 ? `Drag & drop or click to browse · up to ${plural(quota.slots, 'property', 'properties')} right now` : 'Drag & drop or click to browse')}

            {selected.length > 0 && <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 px-4 py-3">
                    <div className="flex items-center gap-3 text-sm">
                        <button type="button" onClick={() => setAll(!allChecked)} disabled={busy} className="font-medium text-[#E8730A] hover:underline disabled:opacity-50">{allChecked ? 'Deselect All' : 'Select All'}</button>
                        <span className="text-gray-500 dark:text-gray-400"><b className="text-gray-900 dark:text-white">{checked.length}</b> of {selected.length} selected</span>
                    </div>
                    <div className="grid grid-cols-2 sm:flex gap-2">
                        <Button type="button" variant="outline" size="sm" disabled={busy || !checked.length} onClick={() => remove(checked.map(item => item.id))}
                            className="rounded-full text-red-600 dark:text-red-400 border-red-200 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/15"><Trash2 className="w-4 h-4 mr-1" />Remove Selected</Button>
                        <Button type="button" size="sm" disabled={blocked || !checked.length || checked.length > quota.slots} onClick={() => void uploadSelected()}
                            className="rounded-full bg-[#E8730A] hover:bg-[#C45F08] text-white">{busy ? busyLabel(progress || 'Uploading…') : <><Check className="w-4 h-4 mr-1" />Confirm Selected ({checked.length})</>}</Button>
                    </div>
                </div>
                {checked.length > quota.slots && <p className="p-3 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-lg text-xs text-amber-700 dark:text-amber-400">
                    You selected {plural(checked.length, 'file', 'files')} but can upload {quota.slots} right now. Deselect or remove {plural(checked.length - quota.slots, 'file', 'files')} to continue.</p>}
                <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h4 className="text-sm font-semibold text-gray-900 dark:text-white">Selected Files ({selected.length})</h4>
                        <Button type="button" variant="outline" size="sm" disabled={busy || blocked} onClick={() => bulkInput.current?.click()} className="rounded-full"><Upload className="w-4 h-4 mr-1" />Upload More Files</Button>
                    </div>
                    <div className="space-y-2">
                        {selected.map(item => <div key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 p-3 bg-white dark:bg-white/5 rounded-xl border border-gray-100 dark:border-white/10">
                            <input type="checkbox" aria-label={`Select ${item.file.name}`} checked={item.checked} disabled={busy} onChange={event => update(item.id, { checked: event.target.checked })} className="h-4 w-4 accent-[#E8730A]" />
                            <div className="hidden sm:flex w-9 h-9 rounded-full bg-[#E8730A]/10 items-center justify-center flex-shrink-0"><FileText className="w-4 h-4 text-[#E8730A]" /></div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{item.file.name}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400">{(item.file.size / 1024 / 1024).toFixed(2)} MB</p>
                            </div>
                            <select aria-label={`Report type for ${item.file.name}`} value={item.kind} disabled={busy} onChange={event => update(item.id, { kind: event.target.value as DocumentKind })}
                                className="col-start-2 row-start-2 sm:col-auto sm:row-auto justify-self-start -ml-2 sm:ml-0 h-8 px-2 rounded-lg border-0 bg-transparent text-xs font-medium text-[#E8730A] focus:outline-none focus:ring-1 focus:ring-[#E8730A]">
                                <option value="home_inspection">Home Inspection</option>
                                <option value="4point">4-point Inspection</option>
                            </select>
                            <button type="button" aria-label={`Remove ${item.file.name}`} onClick={() => remove([item.id])} disabled={busy} className="col-start-3 row-start-1 sm:col-auto sm:row-auto p-1 text-gray-400 hover:text-red-600 disabled:opacity-50"><X className="w-4 h-4" /></button>
                        </div>)}
                    </div>
                </div>
            </>}
            <p className="text-xs text-gray-500 dark:text-gray-400 text-center">Each PDF creates its own saved draft. Up to 25 MB and 300 pages per PDF; encrypted PDFs are not supported.</p>
        </div>}

        {flow === 'manual' && <div className="space-y-6">
            <div className="text-center">
                <div className="w-16 h-16 bg-[#E8730A]/10 rounded-full flex items-center justify-center mx-auto mb-4"><PenLine className="w-8 h-8 text-[#E8730A]" /></div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Enter Property Manually</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">We&apos;ll create a saved draft, then you can add the client, address, systems, improvements and interests. Documents can be attached later.</p>
            </div>
            <Button type="button" onClick={() => void manual()} disabled={blocked} className={primaryButton}>{busy ? busyLabel('Creating draft…') : 'Start a manual draft'}</Button>
        </div>}

        {rows.length > 0 && <div className="rounded-2xl border border-gray-100 dark:border-white/10 bg-white dark:bg-white/5 p-4 md:p-6 space-y-3">
            <div>
                <h4 className="text-sm font-semibold text-gray-900 dark:text-white">Uploaded properties</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400">Each upload has its own saved draft. Review and confirm properties individually.</p>
            </div>
            {rows.map((row, index) => <div key={row.propertyId ?? `${row.name}-${index}`} className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 dark:border-white/10 pt-3 text-sm">
                <div className="min-w-0 flex items-center gap-3">
                    {row.error ? <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" /> : <Check className="w-5 h-5 text-emerald-500 flex-shrink-0" />}
                    <div className="min-w-0"><p className="font-medium break-all text-gray-900 dark:text-white">{row.name}</p>
                        {row.error ? <p className="text-xs text-red-600">{row.error}</p> : <p className="text-xs text-gray-500 dark:text-gray-400">Saved · extraction continues in the background</p>}</div>
                </div>
                {row.propertyId && <Link href={draftHref(row.propertyId)} className="rounded-full border border-gray-200 dark:border-white/10 px-4 py-1.5 text-xs font-semibold text-[#1F1F1F] dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/10">Review property</Link>}
            </div>)}
        </div>}
    </div>
}
