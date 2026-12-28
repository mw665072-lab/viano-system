"use client"

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { editPropertyHref, listQuery } from '@/lib/properties-view'
import { ApiError, onboardingAPI } from '@/lib/api'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { LinesSkeleton } from '@/components/skeletons/pages'

/** Every confirmed property keeps an entry point for its wins, interests and new reports. */
export function OnboardingSummary({ propertyId }: { propertyId: string }) {
    const list = listQuery(useSearchParams())
    const result = useKeyedRequest(propertyId, () => onboardingAPI.review(propertyId))
    // Confirmed in the earlier flow: nothing to count yet, but it opens for editing like any other.
    const legacy = result.error instanceof ApiError && result.error.status === 409 && (result.error.detail as { code?: string } | null)?.code === 'legacy_confirmed'
    if (!legacy && result.error instanceof ApiError && [404, 409].includes(result.error.status)) return null
    if (result.isLoading) return <div className="px-4 py-3 sm:px-6"><LinesSkeleton label="Loading saved onboarding details" /></div>
    if (result.error && !legacy) return <p className="px-4 sm:px-6 py-3 text-sm text-ink-muted">Saved onboarding details could not load. <button type="button" onClick={result.retry} className="underline">Retry details</button></p>
    if (!result.data && !legacy) return null
    const review = result.data, edit = editPropertyHref(propertyId, list)
    return <section className="px-4 sm:px-6 py-4 border-t border-control-border space-y-2">
        <h3 className="text-base font-semibold">Negotiated wins & client interests</h3>
        <p className="text-sm text-ink-muted">{review ? `${review.improvements.length} negotiated wins · ${review.saved_interest_count} saved interests${review.needs_review_count > 0 ? ` · ${review.needs_review_count} need review` : ''}` : 'Add what was negotiated and what your client enjoys, so messages feel personal.'}</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href={edit} className="inline-flex min-h-8 items-center text-sm font-medium text-primary-strong underline">Edit wins & interests</Link>
            <Link href={`${edit}#new-report`} className="inline-flex min-h-8 items-center text-sm font-medium text-primary-strong underline">Add a new inspection report</Link>
        </div>
    </section>
}
