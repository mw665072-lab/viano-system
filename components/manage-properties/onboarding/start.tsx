"use client"

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ApiError, onboardingAPI, getFriendlyErrorMessage } from '@/lib/api'
import { useUploadQuota } from '@/lib/use-upload-quota'
import { resolvePlanLimitAction, type LimitAction } from '@/lib/property-quota'
import { validatePdf, type DocumentKind } from '@/lib/onboarding'
import { PlanLimitNotice } from '@/components/billing/plan-limit-notice'
import { Section, Field, selectClass, actionClass } from './fields'

interface UploadRow { name: string; propertyId?: string; jobId?: string; error?: string }
export function OnboardingStart() {
    const router = useRouter()
    const quota = useUploadQuota()
    const [files, setFiles] = useState<File[]>([])
    const [kind, setKind] = useState<DocumentKind>('home_inspection')
    const [busy, setBusy] = useState(false)
    const [progress, setProgress] = useState('')
    const [rows, setRows] = useState<UploadRow[]>([])
    const [error, setError] = useState<string | null>(null)
    const [limit, setLimit] = useState<LimitAction | null>(null)
    const lock = useRef(false), alive = useRef(true)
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
    const manual = async () => {
        if (lock.current) return
        lock.current = true; setBusy(true); setError(null)
        try {
            const review = await onboardingAPI.create()
            if (alive.current) router.push(`/manage-properties/add-properties?draft=${encodeURIComponent(review.property_id)}`)
        } catch (err) { await explain(err) }
        finally { lock.current = false; if (alive.current) setBusy(false) }
    }
    const upload = async () => {
        if (lock.current || !files.length) return
        const bad = files.map(file => validatePdf(file)).find(Boolean)
        if (bad) { setError(bad); return }
        if (files.length > quota.slots) { setError(`You have ${quota.slots} upload slots available. Choose fewer files or review your saved drafts.`); return }
        lock.current = true; setBusy(true); setError(null); setRows([])
        const completed: UploadRow[] = []
        try {
            for (const [index, file] of files.entries()) {
                if (!alive.current) break
                setProgress(`Saving report ${index + 1} of ${files.length}…`)
                try {
                    const result = await onboardingAPI.upload(file, kind)
                    completed.push({ name: file.name, propertyId: result.property_id, jobId: result.job_id })
                    if (alive.current) setRows([...completed])
                } catch (err) {
                    completed.push({ name: file.name, error: getFriendlyErrorMessage(err, 'Upload could not be confirmed. Check your drafts before uploading again.') })
                    completed.push(...files.slice(index + 1).map(pending => ({ name: pending.name, error: 'Not uploaded. Resolve the earlier error, then select this report again.' })))
                    if (alive.current) setRows([...completed])
                    await explain(err)
                    // A quota change or uncertain transport outcome needs a review before more creates.
                    break
                }
            }
            if (alive.current && files.length === 1 && completed[0]?.propertyId) router.push(`/manage-properties/add-properties?draft=${encodeURIComponent(completed[0].propertyId)}`)
        } finally {
            lock.current = false
            if (alive.current) { setBusy(false); setProgress(''); setFiles([]); await quota.refresh() }
        }
    }
    const blocked = busy || quota.isLoading || !!quota.error || !!quota.blocker || quota.slots < 1
    return <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
        <div><h1 className="text-2xl font-bold">Add a property</h1><p className="mt-2 text-sm text-gray-500">Start with a report or enter the property manually. Review the facts before creating reminders.</p></div>
        {quota.isLoading && <p role="status" className="text-sm text-gray-500">Checking available property slots…</p>}
        {quota.error && <p role="alert" className="text-sm text-red-600">{quota.error} <button type="button" className="underline" onClick={() => void quota.refresh()}>Retry quota check</button></p>}
        {(quota.blocker || limit) && <PlanLimitNotice action={quota.blocker?.action ?? limit!} message={quota.blocker?.message ?? 'Your plan needs attention before another property can be added.'} onPlanChanged={() => { setLimit(null); void quota.refresh() }} />}
        {!quota.isLoading && !quota.error && <p className="text-sm text-gray-500">{quota.slots} upload {quota.slots === 1 ? 'slot' : 'slots'} available. Saved drafts reserve slots. <Link href="/manage-properties?status=Draft" className="underline">Review saved drafts</Link></p>}
        {error && <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">{error}</p>}
        <fieldset disabled={busy} className="grid md:grid-cols-2 gap-5">
            <Section title="Upload inspection reports" description="Select one PDF per property, or multiple PDFs for bulk intake. Add a second report for the same home during review.">
                <Field title="Report type"><select className={selectClass} value={kind} onChange={e => setKind(e.target.value as DocumentKind)}><option value="home_inspection">Home inspection</option><option value="4point">4-point inspection</option></select></Field>
                <Field title="PDF reports"><input key={rows.length && !busy ? 'done' : 'select'} className="text-sm w-full file:mr-3 file:rounded-lg file:border-0 file:bg-orange-50 file:p-3 file:text-orange-800" type="file" accept=".pdf,application/pdf" multiple onChange={e => setFiles(Array.from(e.target.files ?? []))} /></Field>
                <p className="text-xs text-gray-500">Up to 25 MB and 300 pages per PDF. Encrypted PDFs are not supported.</p>
                <button type="button" className={`${actionClass} w-full bg-[#E8730A] text-white hover:bg-[#d1670a]`} disabled={blocked || !files.length} onClick={() => void upload()}>{busy ? progress || 'Saving…' : files.length > 1 ? `Upload ${files.length} reports` : 'Upload & review'}</button>
            </Section>
            <Section title="Enter manually" description="Create a saved draft, then add property details, systems, improvements and interests. Documents can be attached later."><button type="button" className={`${actionClass} w-full`} disabled={blocked} onClick={() => void manual()}>Start a manual draft</button></Section>
        </fieldset>
        {rows.length > 0 && <Section title="Uploaded properties" description="Each successful upload has its own saved draft. Review and confirm properties individually.">{rows.map((row, index) => <div key={row.propertyId ?? index} className="flex flex-wrap justify-between gap-3 border-b border-gray-100 dark:border-white/10 pb-3 text-sm"><div className="min-w-0"><p className="font-medium break-all">{row.name}</p>{row.error && <p className="text-red-600">{row.error}</p>}{row.propertyId && <p className="text-gray-500">Saved · extraction continues in the background</p>}</div>{row.propertyId && <Link className={`${actionClass} self-start`} href={`/manage-properties/add-properties?draft=${encodeURIComponent(row.propertyId)}`}>Review property</Link>}</div>)}</Section>}
    </div>
}
