"use client"

import { useCallback, useEffect, useRef, useState } from 'react'
import { verificationAPI, type VerificationRequest, type PropertyVerificationStatus, type VerificationTrigger } from '@/lib/api'
import { verificationMessage, watchVerification } from '@/lib/verification-flow'
import { FeatureAccessNotice, useCapabilities } from '@/components/billing/capabilities'

interface Props { propertyId: string; reason?: VerificationTrigger; onResolved?: () => void }

// A property switch gets a separate command, controller and completion set.
export function VerificationPanel(props: Props) {
    return <VerificationPanelBody key={`${props.propertyId}:${props.reason ?? 'open_property'}`} {...props} />
}

function VerificationPanelBody({ propertyId, reason = 'open_property', onResolved }: Props) {
    const { capabilities } = useCapabilities()
    const [request, setRequest] = useState<VerificationRequest | null>(null)
    const [status, setStatus] = useState<PropertyVerificationStatus | null>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(false)
    const command = useRef<Promise<VerificationRequest> | null>(null)
    const controller = useRef<AbortController | null>(null)
    const completed = useRef(new Set<string>())
    const resolved = useRef(onResolved)
    useEffect(() => { resolved.current = onResolved }, [onResolved])

    const observe = useCallback((initial: Promise<VerificationRequest>) => {
        controller.current?.abort()
        const active = new AbortController()
        controller.current = active
        setBusy(true)
        setError(false)
        watchVerification(initial, verificationAPI.getRequest, current => {
            setRequest(current)
            if (current.state === 'completed' && current.request_id && !completed.current.has(current.request_id)) {
                completed.current.add(current.request_id)
                resolved.current?.()
            }
        }, active.signal).then(async () => {
            if (active.signal.aborted) return
            const summary = await verificationAPI.getStatus(propertyId)
            if (!active.signal.aborted) setStatus(summary)
        }).catch(() => { if (!active.signal.aborted) setError(true) })
            .finally(() => { if (!active.signal.aborted) setBusy(false) })
    }, [propertyId])

    useEffect(() => {
        // Reuse the promise during React StrictMode's effect replay; never POST on a polling tick.
        command.current ??= verificationAPI.refresh(propertyId, reason)
        observe(command.current)
        return () => controller.current?.abort()
    }, [observe, propertyId, reason])

    const readStatus = () => observe(verificationAPI.getStatus(propertyId).then(summary =>
        summary.latest_request ?? { request_id: null, state: 'skipped', reason: summary.reason }
    ))
    const allowed = capabilities.permit_verification?.allowed === true
    useEffect(() => {
        let live = true
        verificationAPI.getStatus(propertyId).then(summary => {
            if (live) setStatus(summary)
        }).catch(() => {})
        return () => { live = false }
    }, [propertyId, allowed])
    const active = request?.state === 'pending' || request?.state === 'running'
    return <section aria-label="System verification" className="my-4 rounded-xl border border-gray-200 dark:border-white/10 p-4 space-y-2">
        <h3 className="text-sm font-semibold">System verification</h3>
        {!allowed && <FeatureAccessNotice feature="permit_verification" />}
        <p role="status" aria-live="polite" className="text-sm text-gray-500 dark:text-gray-400">
            {error ? 'We could not check verification status. Retry the status check below.' : busy && !request ? 'Checking verification status…' : verificationMessage(request, request?.reason ?? status?.reason)}
        </p>
        {request?.next_retry_at && <p className="text-xs text-gray-500">Scheduled retry: {new Date(request.next_retry_at).toLocaleString()}</p>}
        {status?.last_checked_at && <p className="text-xs text-gray-500">Last checked: {new Date(status.last_checked_at).toLocaleString()}</p>}
        {status?.next_eligible_at && <p className="text-xs text-gray-500">Next new lookup: {new Date(status.next_eligible_at).toLocaleString()}. Saved evidence may be reused sooner.</p>}
        {!!status?.open_review_count && <a href={`/messages/property/${encodeURIComponent(propertyId)}`} className="text-sm underline">Review {status.open_review_count} system update {status.open_review_count === 1 ? 'check' : 'checks'}</a>}
        <div className="flex flex-wrap gap-3 text-sm">
            <button type="button" onClick={readStatus} disabled={busy} className="underline disabled:opacity-50">Check status</button>
            {allowed && <button type="button" disabled={busy || !!active || !status?.eligible}
                onClick={() => observe(verificationAPI.refresh(propertyId, 'manual_refresh'))}
                className="rounded-lg border px-3 py-1 disabled:opacity-50">Refresh verification</button>}
        </div>
    </section>
}
