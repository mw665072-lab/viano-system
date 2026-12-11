"use client"

import { useEffect, useRef, useState } from 'react'
import { HelpCircle, Loader2 } from 'lucide-react'
import { getFriendlyErrorMessage, onboardingAPI } from '@/lib/api'
import { label, type DraftReview, type PendingReplacement } from '@/lib/onboarding'

function question(item: PendingReplacement): string {
    const what = label(item.category)
    return item.installed_year
        ? `Which ${what} unit was replaced in ${item.installed_year}?`
        : `Which ${what} unit was replaced?`
}

function choiceText(choice: PendingReplacement['choices'][number]): string {
    const parts = [choice.name || label(choice.system_type)]
    if (choice.brand) parts.push(choice.brand)
    if (choice.age_at_inspection != null) parts.push(`${choice.age_at_inspection} yrs at inspection`)
    return parts.join(' · ')
}

/**
 * A negotiated full replacement names a category with several units (two HVAC units, for example).
 * Systems are read from the report after confirmation, so the unit is asked here; the reminders of
 * those units wait for the answer.
 *
 * Pass `review` when the caller already has it (the review page); otherwise it is fetched, and
 * refetched when `refreshKey` changes. Properties outside the onboarding flow show nothing.
 */
export function PendingReplacements({ propertyId, review, refreshKey, onResolved }: {
    propertyId: string
    review?: DraftReview
    refreshKey?: unknown
    onResolved?: (next: DraftReview) => void
}) {
    const [fetched, setFetched] = useState<DraftReview | null>(null)
    const [busy, setBusy] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)
    const alive = useRef(true)
    useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
    useEffect(() => {
        if (review) return
        let live = true
        onboardingAPI.review(propertyId).then(next => { if (live) setFetched(next) }).catch(() => { /* Legacy property: nothing to ask. */ })
        return () => { live = false }
    }, [propertyId, review, refreshKey])
    const items = (review ?? fetched)?.pending_replacements ?? []
    if (items.length === 0) return null

    const choose = async (improvementId: string, systemId: string) => {
        if (busy) return
        setBusy(systemId); setError(null)
        try {
            const next = await onboardingAPI.resolveReplacement(propertyId, improvementId, systemId)
            if (!alive.current) return
            setFetched(next)
            onResolved?.(next)
        } catch (err) {
            if (alive.current) setError(getFriendlyErrorMessage(err, 'Could not save this answer. Please try again.'))
        } finally {
            if (alive.current) setBusy(null)
        }
    }

    return <div className="mb-4 space-y-2">
        {items.map(item => <div key={item.improvement_id} role="group" aria-label={question(item)}
            className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3.5 space-y-3">
            <div className="flex items-start gap-3">
                <HelpCircle className="w-5 h-5 text-amber-600 dark:text-amber-300 flex-shrink-0 mt-0.5" />
                <div className="text-sm">
                    <p className="font-medium text-[#0C1D38] dark:text-gray-100">{question(item)}</p>
                    <p className="text-gray-600 dark:text-gray-300">The report lists more than one. Reminders for these units start once you choose.</p>
                </div>
            </div>
            <div className="flex flex-wrap gap-2 pl-8">
                {item.choices.map(choice => <button key={choice.system_id} type="button" disabled={!!busy}
                    onClick={() => void choose(item.improvement_id, choice.system_id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-white/5 px-3 py-1.5 text-sm font-medium text-gray-800 dark:text-gray-100 hover:bg-amber-100 dark:hover:bg-amber-500/20 disabled:opacity-50">
                    {busy === choice.system_id && <Loader2 className="w-4 h-4 animate-spin" />}{choiceText(choice)}
                </button>)}
            </div>
        </div>)}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
}
