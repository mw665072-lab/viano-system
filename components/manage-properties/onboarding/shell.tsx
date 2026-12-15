"use client"

import { useEffect, useState, type KeyboardEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import { Check } from 'lucide-react'
import { useUploadQuota } from '@/lib/use-upload-quota'
import { fetchBillingStatus } from '@/lib/dashboard-data'
import type { BillingStatusResponse } from '@/lib/api'
import './onboarding.css'

export function useAddPropertyUsage() {
    const quota = useUploadQuota()
    const params = useSearchParams()
    const [billing, setBilling] = useState<BillingStatusResponse | null>(null)
    useEffect(() => { let live = true; fetchBillingStatus().then(value => { if (live) setBilling(value) }).catch(() => {}); return () => { live = false } }, [])
    const used = quota.quota?.current_count
    const limit = quota.quota?.max_allowed
    const full = used != null && limit != null && used >= limit
    const allocation = quota.quota?.brokerage_allocation
    const brokerage = Boolean(allocation || billing?.funding_source === 'brokerage' || billing?.plan === 'brokerage')
    const brokerageFull = allocation ? allocation.used >= allocation.limit || (!quota.quota?.billing_lock && !!billing && billing.funding_source === 'brokerage' && full) : brokerage && full
    const firstHome = params.get('welcome') === '1' && used === 0 && (quota.quota?.pending_drafts ?? 0) === 0
    return { quota, used, limit, full, brokerage, brokerageFull, firstHome, plan: billing?.plan_name }
}

const steps = ['Add a document', 'Review details', 'Activate on Viano']
export function OnboardingProgress({ step }: { step: 1 | 2 | 3 }) {
    const { quota, used, limit, brokerage } = useAddPropertyUsage()
    const allocation = quota.quota?.brokerage_allocation
    return <div className="onboarding-progress">
        <ol aria-label="Property setup progress">{steps.map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined} data-state={index + 1 < step ? 'complete' : index + 1 === step ? 'current' : 'upcoming'}>
            <span className="step-circle">{index + 1 < step ? <Check size={16} /> : index + 1}</span><span className="step-name">{label}</span>
        </li>)}</ol>
        <div className="onboarding-mobile-step"><strong>Step {step} of 3 · {steps[step - 1]}</strong><span>{quota.quota ? `${quota.slots} slots left` : 'Checking slots…'}</span></div>
        <p className="onboarding-usage">{used != null && limit != null ? <><strong>{allocation?.used ?? used} of {allocation?.limit ?? limit}</strong> {brokerage ? 'in your brokerage allocation' : <>properties used · {quota.quota?.remaining} left</>}</> : 'Checking property usage…'}</p>
    </div>
}

/** Roving focus and selection follow the WAI-ARIA radio keyboard pattern. */
export function radioKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
    const radios = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)'))
    if (!radios.length) return
    event.preventDefault()
    const index = radios.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? radios.length - 1 : (index + (['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1) + radios.length) % radios.length
    radios[next].focus(); radios[next].click()
}
