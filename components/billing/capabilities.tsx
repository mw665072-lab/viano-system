"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { ApiError, CAPABILITIES_STORAGE_KEY, getCurrentUserId, type FeatureCapability, type PaidFeature } from '@/lib/api'
import { capabilityAction } from '@/lib/verification-flow'
import { fetchBillingStatus } from '@/lib/dashboard-data'
import { fetchCurrentUser } from '@/lib/current-user'
import { Skeleton } from '@/components/ui/skeleton'
import { PlanLimitNotice } from './plan-limit-notice'

type Capabilities = Partial<Record<PaidFeature, FeatureCapability>>
const Context = createContext({ capabilities: {} as Capabilities, loading: true, error: false, revision: 0, fundingSource: 'individual', brokerageName: '', refresh: () => {} })

/**
 * The last access answer, saved in localStorage so the next page load can show it at once and
 * re-check in the background. Stored with the user id it belongs to: another user's answer is
 * never reused (and is removed), and sign-out removes it (clearAuth).
 */
interface SavedAccess { userId: string; at: number; capabilities: Capabilities; fundingSource: string; brokerageName: string }

function readSavedAccess(): SavedAccess | null {
    if (typeof window === 'undefined') return null
    const userId = getCurrentUserId()
    try {
        const saved = JSON.parse(localStorage.getItem(CAPABILITIES_STORAGE_KEY) ?? 'null') as SavedAccess | null
        if (!saved) return null
        if (userId && saved.userId === userId && saved.capabilities && typeof saved.capabilities === 'object') return saved
        localStorage.removeItem(CAPABILITIES_STORAGE_KEY)
    } catch {
        try { localStorage.removeItem(CAPABILITIES_STORAGE_KEY) } catch { /* storage unavailable */ }
    }
    return null
}

function saveAccess(access: Pick<SavedAccess, 'capabilities' | 'fundingSource' | 'brokerageName'>) {
    const userId = getCurrentUserId()
    if (!userId) return
    const saved: SavedAccess = { userId, at: Date.now(), ...access }
    try { localStorage.setItem(CAPABILITIES_STORAGE_KEY, JSON.stringify(saved)) } catch { /* storage full or blocked */ }
}

/**
 * Feature access, from GET /api/auth/user/me (`capabilities.features`): the request the sidebar and
 * header already make, so access arrives with the user and never waits on /api/billing/status.
 * `fresh: false` accepts a user answer read moments ago (page load); re-checks ask again.
 * A backend whose user/me has no capabilities falls back to billing status.
 */
async function fetchFeatureAccess(fresh: boolean): Promise<Capabilities | null> {
    const user = await fetchCurrentUser(fresh)
    const features = user.capabilities?.features
    if (features && typeof features === 'object') return features
    return (await fetchBillingStatus()).capabilities ?? null
}

/**
 * Scoped to the authenticated layout (and keyed by user id there). Access is "unknown" only on a
 * first visit with nothing saved; otherwise the saved answer is shown and re-checked quietly.
 * The funding source (who pays: the user or their brokerage) comes from billing status, read in
 * the background; it labels the sidebar's plan button and never holds up feature access.
 */
export function CapabilitiesProvider({ children }: { children: ReactNode }) {
    // Read once per mount. The provider only mounts on the client, after the auth check.
    const [saved] = useState(readSavedAccess)
    const [capabilities, setCapabilities] = useState<Capabilities>(() => saved?.capabilities ?? {})
    const [loading, setLoading] = useState(saved === null)
    const [error, setError] = useState(false)
    const [fundingSource, setFundingSource] = useState(saved?.fundingSource ?? 'individual')
    const [brokerageName, setBrokerageName] = useState(saved?.brokerageName ?? '')
    const [revision, setRevision] = useState(0)
    const generation = useRef(0)
    const lastFetched = useRef(0)
    const hadSaved = useRef(saved !== null)
    // Serialized last access, so a re-check that returns the same access changes nothing.
    const snapshot = useRef(saved ? JSON.stringify(saved.capabilities) : '')
    const known = useRef<Capabilities | null>(saved?.capabilities ?? null)
    const funding = useRef({ fundingSource: saved?.fundingSource ?? 'individual', brokerageName: saved?.brokerageName ?? '' })
    const pathname = usePathname()

    /**
     * background=false: forget current access and show the loading state (first load, billing changed).
     * background=true: re-check quietly, keeping current access on screen; only a changed answer re-renders.
     * Throttled background checks are skipped if access was checked moments ago.
     */
    const load = useCallback((background: boolean, throttled = false, fresh = true) => {
        if (throttled && (lastFetched.current === 0 || Date.now() - lastFetched.current < 15_000)) return
        const current = ++generation.current
        lastFetched.current = Date.now()
        if (!background) {
            snapshot.current = ''
            known.current = null
            setCapabilities({})
            setLoading(true)
            setError(false)
        }
        // Joins a user read already in flight (the sidebar's, the header's) instead of sending another.
        fetchFeatureAccess(fresh).then(next => {
            if (current !== generation.current) return
            setError(!next)
            if (!next) return
            known.current = next
            saveAccess({ capabilities: next, ...funding.current })
            const serialized = JSON.stringify(next)
            if (serialized === snapshot.current) return
            snapshot.current = serialized
            // A feature that is no longer allowed switches to its locked state here, in place.
            setCapabilities(next)
            setRevision(value => value + 1)
        }).catch(() => {
            if (current === generation.current) setError(true)
        }).finally(() => { if (current === generation.current) setLoading(false) })

        // In the background, and joined with any status read in flight (e.g. the profile page's).
        fetchBillingStatus().then(result => {
            if (current !== generation.current) return
            const next = { fundingSource: result.funding_source ?? 'individual', brokerageName: result.brokerage_name ?? '' }
            if (next.fundingSource === funding.current.fundingSource && next.brokerageName === funding.current.brokerageName) return
            funding.current = next
            if (known.current) saveAccess({ capabilities: known.current, ...next })
            setFundingSource(next.fundingSource)
            setBrokerageName(next.brokerageName)
        }).catch(() => { /* keep the last known funding source */ })
    }, [])
    const refresh = useCallback(() => load(false), [load])

    const invalidate = useCallback(() => { generation.current += 1 }, [])
    useEffect(() => {
        // With a saved answer, check in the background (no loading state) in this same tick, so the
        // status request starts together with the page's data requests rather than after them.
        // Without one, access is unknown until it returns.
        let cancelled = false
        let startup: ReturnType<typeof setTimeout> | undefined
        // A user answer read moments ago (e.g. right after sign-in) is good enough for the first load.
        if (hadSaved.current) queueMicrotask(() => { if (!cancelled) load(true, false, false) })
        else startup = setTimeout(() => load(false, false, false), 0)
        const denied = (event: Event) => {
            const lock = (event as CustomEvent<FeatureCapability>).detail
            if (!lock?.feature) return
            ++generation.current
            snapshot.current = ''
            // These three features share the backend's effective paid entitlement.
            const locked: Capabilities = Object.fromEntries(['permit_verification', 'property_valuation', 'sale_enrichment']
                .map(feature => [feature, { ...lock, feature, allowed: false }]))
            known.current = locked
            // The server said no: the next page load starts from the locked state too.
            saveAccess({ capabilities: locked, ...funding.current })
            setCapabilities(locked)
            setLoading(false)
            setRevision(value => value + 1)
        }
        const focused = () => load(true, true)
        const restored = (event: PageTransitionEvent) => { if (event.persisted) load(true) }
        window.addEventListener('focus', focused)
        window.addEventListener('pageshow', restored)
        window.addEventListener('viano:billing-changed', refresh)
        window.addEventListener('viano:billing-denied', denied)
        return () => {
            cancelled = true
            clearTimeout(startup)
            invalidate()
            window.removeEventListener('focus', focused)
            window.removeEventListener('pageshow', restored)
            window.removeEventListener('viano:billing-changed', refresh)
            window.removeEventListener('viano:billing-denied', denied)
        }
    }, [load, refresh, invalidate])

    // Navigating inside the app re-checks quietly instead of blanking every gated card.
    useEffect(() => {
        const timer = setTimeout(() => load(true, true), 0)
        return () => clearTimeout(timer)
    }, [pathname, load])

    useEffect(() => {
        const now = Date.now()
        // A boundary already in the past would otherwise re-fire every second forever.
        const boundaries = Object.values(capabilities).filter(c => c?.allowed && c.next_boundary)
            .map(c => Date.parse(c!.next_boundary!)).filter(time => Number.isFinite(time) && time > now)
        if (!boundaries.length) return
        const timer = setTimeout(() => load(true), Math.min(2_147_483_647, Math.max(1000, Math.min(...boundaries) - now)))
        return () => clearTimeout(timer)
    }, [capabilities, load])

    return <Context.Provider value={{ capabilities, loading, error, revision, fundingSource, brokerageName, refresh }}>{children}</Context.Provider>
}

export const useCapabilities = () => useContext(Context)

/**
 * What the app knows about a paid feature right now:
 * - unknown: first visit, nothing saved, still checking (show a skeleton, never text)
 * - allowed / locked: from the saved or latest answer
 * - unavailable: the check failed and there is no answer to show
 */
export type FeatureAccess = 'unknown' | 'allowed' | 'locked' | 'unavailable'

export function useFeatureAccess(feature: PaidFeature): FeatureAccess {
    const { capabilities, loading } = useCapabilities()
    const capability = capabilities[feature]
    if (capability) return capability.allowed ? 'allowed' : 'locked'
    return loading ? 'unknown' : 'unavailable'
}

/**
 * Paid data is requested alongside the access check, not after it: only a known lock (or no answer
 * at all) skips the request. Pass the result as a request's `enabled` flag.
 */
export const shouldRequestPaidData = (access: FeatureAccess) => access === 'unknown' || access === 'allowed'

/** A 402/403 from a paid-data endpoint: the server says the feature is locked, whatever access said. */
export function isAccessDenied(error: unknown): error is ApiError {
    return error instanceof ApiError && (error.status === 402 || error.status === 403)
}

/** The locked capability a 402/403 describes (its detail when it has one; otherwise an upgrade). */
export function deniedCapability(feature: PaidFeature, error: ApiError): FeatureCapability {
    const detail = error.detail && typeof error.detail === 'object' ? error.detail as Partial<FeatureCapability> : {}
    return { billing_action: 'upgrade', ...detail, feature, allowed: false, reason: detail.reason ?? null, next_boundary: null }
}

/** The locked state of a paid feature: upgrade, or fix billing. */
export function LockedFeatureNotice({ capability, onPlanChanged }: { capability: Partial<FeatureCapability>; onPlanChanged?: () => void }) {
    const action = capabilityAction(capability)
    return <PlanLimitNotice action={action} title={action === 'upgrade' ? 'Paid feature' : 'Billing needs attention'}
        buttonLabel={action === 'upgrade' ? 'View plans' : 'Manage billing'}
        message={action === 'upgrade' ? 'An active paid plan is needed for this feature.' : 'Review your billing details to restore access to this feature.'}
        note="Your inspection information, reminders and manual system editing remain available."
        onPlanChanged={onPlanChanged} />
}

/** The default skeleton while access is unknown; usages with their own loading skeleton pass it instead. */
function AccessSkeleton() {
    return <div aria-busy="true" className="flex flex-col gap-2 py-2">
        <span role="status" className="sr-only">Loading</span>
        <Skeleton className="h-4 w-2/3 max-w-full rounded" />
        <Skeleton className="h-4 w-1/2 max-w-full rounded" />
    </div>
}

/**
 * `skeleton`: what to show while access is unknown (first visit only), normally the same skeleton
 * the usage shows while its data loads, so it goes skeleton → data with no jump. Rendered as-is:
 * give it aria-busy="true" and a visually hidden "Loading" label.
 */
export function FeatureAccessNotice({ feature, skeleton }: { feature: PaidFeature; skeleton?: ReactNode }) {
    const { capabilities, refresh } = useCapabilities()
    const access = useFeatureAccess(feature)
    if (access === 'unknown') return <>{skeleton ?? <AccessSkeleton />}</>
    if (access === 'unavailable') return <div role="status" className="p-4 text-sm text-gray-500">
        Feature access could not be checked. <button type="button" onClick={refresh} className="underline">Retry access check</button>
    </div>
    if (access === 'allowed') return null
    return <LockedFeatureNotice capability={capabilities[feature]!} onPlanChanged={refresh} />
}

export function FeatureGate({ feature, skeleton, children }: { feature: PaidFeature; skeleton?: ReactNode; children: ReactNode }) {
    return useFeatureAccess(feature) === 'allowed' ? children : <FeatureAccessNotice feature={feature} skeleton={skeleton} />
}
