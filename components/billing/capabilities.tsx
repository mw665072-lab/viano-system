"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { billingAPI, type FeatureCapability, type PaidFeature } from '@/lib/api'
import { capabilityAction } from '@/lib/verification-flow'
import { PlanLimitNotice } from './plan-limit-notice'

type Capabilities = Partial<Record<PaidFeature, FeatureCapability>>
const Context = createContext({ capabilities: {} as Capabilities, loading: true, error: false, revision: 0, fundingSource: 'individual', brokerageName: '', refresh: () => {} })

/** Scoped to the authenticated layout; unknown access never exposes cached paid data. */
export function CapabilitiesProvider({ children }: { children: ReactNode }) {
    const [capabilities, setCapabilities] = useState<Capabilities>({})
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(false)
    const [fundingSource, setFundingSource] = useState('individual')
    const [brokerageName, setBrokerageName] = useState('')
    const [revision, setRevision] = useState(0)
    const generation = useRef(0)
    const pathname = usePathname()
    const refresh = useCallback(() => {
        const current = ++generation.current
        setCapabilities({})
        setLoading(true)
        setError(false)
        billingAPI.getStatus().then(result => {
            if (current !== generation.current) return
            setCapabilities(result.capabilities ?? {})
            setFundingSource(result.funding_source ?? 'individual')
            setBrokerageName(result.brokerage_name ?? '')
            setError(!result.capabilities)
            setRevision(value => value + 1)
        }).catch(() => {
            if (current === generation.current) setError(true)
        }).finally(() => { if (current === generation.current) setLoading(false) })
    }, [])

    const invalidate = useCallback(() => { generation.current += 1 }, [])
    useEffect(() => {
        const startup = setTimeout(refresh, 0)
        const denied = (event: Event) => {
            const lock = (event as CustomEvent<FeatureCapability>).detail
            if (!lock?.feature) return
            ++generation.current
            // These three features share the backend's effective paid entitlement.
            setCapabilities(Object.fromEntries(['permit_verification', 'property_valuation', 'sale_enrichment']
                .map(feature => [feature, { ...lock, feature, allowed: false }])))
            setLoading(false)
            setRevision(value => value + 1)
        }
        window.addEventListener('focus', refresh)
        window.addEventListener('pageshow', refresh)
        window.addEventListener('viano:billing-changed', refresh)
        window.addEventListener('viano:billing-denied', denied)
        return () => {
            clearTimeout(startup)
            invalidate()
            window.removeEventListener('focus', refresh)
            window.removeEventListener('pageshow', refresh)
            window.removeEventListener('viano:billing-changed', refresh)
            window.removeEventListener('viano:billing-denied', denied)
        }
    }, [refresh, pathname, invalidate])

    useEffect(() => {
        const boundaries = Object.values(capabilities).filter(c => c?.allowed && c.next_boundary)
            .map(c => Date.parse(c!.next_boundary!)).filter(Number.isFinite)
        if (!boundaries.length) return
        const timer = setTimeout(refresh, Math.min(2_147_483_647, Math.max(1000, Math.min(...boundaries) - Date.now())))
        return () => clearTimeout(timer)
    }, [capabilities, refresh])

    return <Context.Provider value={{ capabilities, loading, error, revision, fundingSource, brokerageName, refresh }}>{children}</Context.Provider>
}

export const useCapabilities = () => useContext(Context)

export function FeatureAccessNotice({ feature }: { feature: PaidFeature }) {
    const { capabilities, loading, refresh } = useCapabilities()
    const capability = capabilities[feature]
    if (loading) return <p role="status" className="p-4 text-sm text-gray-500">Checking feature access…</p>
    if (!capability) return <div role="status" className="p-4 text-sm text-gray-500">
        Feature access could not be checked. <button type="button" onClick={refresh} className="underline">Retry access check</button>
    </div>
    if (capability.allowed) return null
    const action = capabilityAction(capability)
    return <PlanLimitNotice action={action} title={action === 'upgrade' ? 'Paid feature' : 'Billing needs attention'}
        buttonLabel={action === 'upgrade' ? 'View plans' : 'Manage billing'}
        message={action === 'upgrade' ? 'An active paid plan is needed for this feature.' : 'Review your billing details to restore access to this feature.'}
        note="Your inspection information, reminders and manual system editing remain available."
        onPlanChanged={refresh} />
}

export function FeatureGate({ feature, children }: { feature: PaidFeature; children: ReactNode }) {
    const { capabilities } = useCapabilities()
    return capabilities[feature]?.allowed ? children : <FeatureAccessNotice feature={feature} />
}
