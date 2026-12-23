"use client"

import { useState } from 'react'
import { FileUp, Trash2 } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { jobIsActive, latestTimelineJob, type DocumentKind, type DraftReview } from '@/lib/onboarding'
import { actionClass, Field, inputClass, Note, primaryClass, Section } from './fields'
import { JobStatus } from './jobs'

const KINDS: { kind: DocumentKind; title: string }[] = [
    { kind: '4point', title: '4-point inspection' },
    { kind: 'home_inspection', title: 'Home inspection' },
]
const street = (value: string | null | undefined) => (value ?? '').split(',')[0].toLowerCase().replace(/[^a-z0-9]/g, '')

/** Upload a newer report (one or both types), check its date, then rebuild the timeline from it. */
export function NewReport({ review, busy, onUpload, onBuild, onRetry, onRemove, onSettled }: {
    review: DraftReview; busy: boolean
    onUpload: (files: { file: File; kind: DocumentKind }[]) => Promise<boolean>
    onBuild: (documentIds: string[], inspectionDate: string) => void
    onRetry: (jobId: string) => void; onRemove: (documentId: string) => void; onSettled: () => void
}) {
    const [files, setFiles] = useState<Partial<Record<DocumentKind, File>>>({})
    const [uploadKey, setUploadKey] = useState(0)
    const [typedDate, setTypedDate] = useState<string | null>(null)
    const reports = review.documents.filter(doc => doc.is_new)
    const jobFor = (id: string) => review.jobs.filter(job => job.kind === 'extraction' && job.document_id === id && job.status !== 'retried').at(-1)
    const build = latestTimelineJob(review)
    const building = build?.kind === 'rebuild' && jobIsActive(build)
    const reading = reports.some(doc => { const job = jobFor(doc.document_id); return job && jobIsActive(job) })
    const found = reports.map(doc => jobFor(doc.document_id)?.result.identity).filter(identity => identity != null)
    const date = typedDate ?? found.map(identity => identity.inspection_date?.slice(0, 10) ?? '').sort().at(-1) ?? ''
    const onFile = review.identity.inspection_date?.slice(0, 10)
    const older = Boolean(date && onFile && date < onFile)
    const otherAddress = found.find(identity => identity.address && street(identity.address) !== street(review.identity.address))?.address
    const open = KINDS.filter(({ kind }) => !reports.some(doc => doc.doc_type === kind))
    const chosen = open.flatMap(({ kind }) => files[kind] ? [{ file: files[kind], kind }] : [])
    const summary = build?.kind === 'rebuild' && build.status === 'completed' ? build.result.summary : undefined

    return <Section id="new-report" icon={<FileUp />} title="New inspection report" description="Upload a newer 4-point, home inspection or both. Viano rebuilds the whole message timeline from it, using the wins and interests saved above.">
        {summary && !reports.length && <p role="status" className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
            Your new timeline is ready: {summary.messages_planned} messages planned · {summary.systems_updated + summary.systems_added} systems from the report · {summary.systems_kept} kept as they were.</p>}
        {build?.kind === 'rebuild' && (building || build.status === 'failed') && <>
            <JobStatus job={build} disabled={busy} onSettled={onSettled} onRetry={onRetry} />
            {building && <Note>Your current messages stay in place until the new timeline is ready. You can leave this page.</Note>}
        </>}
        {!building && <>
            {reports.map(doc => { const job = jobFor(doc.document_id); return <div key={doc.document_id} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 p-3 text-sm dark:border-white/10">
                    <div className="min-w-0"><p className="font-medium break-all">{doc.filename}</p><p className="text-xs text-gray-500">{KINDS.find(item => item.kind === doc.doc_type)?.title}</p></div>
                    <button type="button" className={`${actionClass} text-red-600 dark:text-red-400`} disabled={busy || Boolean(job && jobIsActive(job))} onClick={() => onRemove(doc.document_id)} aria-label={`Remove ${doc.filename}`}><Trash2 className="h-4 w-4" />Remove</button>
                </div>
                {job && job.status !== 'completed' && <JobStatus job={job} disabled={busy} onSettled={onSettled} onRetry={onRetry} />}
            </div> })}
            {open.length > 0 && <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">{open.map(({ kind, title }) => <Field key={`${kind}:${uploadKey}`} title={`${title} PDF${reports.length ? ' (optional)' : ''}`}>
                    <input type="file" accept=".pdf,application/pdf" disabled={busy} className="w-full text-sm text-gray-600 dark:text-gray-300 file:mr-3 file:rounded-full file:border-0 file:bg-gray-100 file:px-4 file:py-2 file:text-sm file:font-medium dark:file:bg-white/10 dark:file:text-gray-200"
                        onChange={event => { const file = event.target.files?.[0]; setFiles(current => ({ ...current, [kind]: file })) }} /></Field>)}</div>
                <button type="button" className={actionClass} disabled={busy || !chosen.length} onClick={() => void onUpload(chosen).then(done => { if (done) { setFiles({}); setUploadKey(key => key + 1) } })}>{chosen.length > 1 ? 'Upload both reports' : 'Upload report'}</button>
            </div>}
            {reports.length > 0 && !reading && <div className="space-y-4 border-t border-gray-100 pt-5 dark:border-white/10">
                {otherAddress && <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">This report is for <b>{otherAddress}</b>, but this property is <b>{review.identity.address}</b>. Check that it’s the right report.</p>}
                <div className="max-w-xs"><Field title="Inspection date on the new report"><Input className={inputClass} type="date" value={date} aria-invalid={older} onChange={event => setTypedDate(event.target.value)} /></Field></div>
                {older && <p role="alert" className="text-sm text-red-600 dark:text-red-400">This date is older than the report on file ({onFile}). Upload a newer report.</p>}
                <ul className="list-disc space-y-1 pl-5 text-sm text-gray-600 dark:text-gray-300">
                    <li>Messages not sent yet are replaced. Your contact history stays.</li>
                    <li>Systems in the report are updated. Anything it doesn’t cover, units you added yourself, and newer replacements stay.</li>
                </ul>
                <button type="button" className={`${primaryClass} px-6 py-3`} disabled={busy || !date || older} onClick={() => onBuild(reports.map(doc => doc.document_id), date)}>Build new timeline</button>
            </div>}
        </>}
    </Section>
}
