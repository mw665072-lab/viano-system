"use client"

import Link from 'next/link'
import { ApiError, onboardingAPI } from '@/lib/api'
import { useKeyedRequest } from '@/lib/use-keyed-request'

/** Confirmed structured properties retain an entry point for reviewing facts and editing interests. */
export function OnboardingSummary({ propertyId }: { propertyId: string }) {
    const result = useKeyedRequest(propertyId, () => onboardingAPI.review(propertyId))
    // Legacy confirmed properties cannot opt into draft onboarding; keep their existing controls.
    if (result.error instanceof ApiError && [404, 409].includes(result.error.status)) return null
    if (result.isLoading) return <p role="status" className="px-4 sm:px-6 py-3 text-sm text-gray-500">Loading saved onboarding details…</p>
    if (result.error) return <p className="px-4 sm:px-6 py-3 text-sm text-gray-500">Saved onboarding details could not load. <button type="button" onClick={result.retry} className="underline">Retry details</button></p>
    if (!result.data) return null
    const review = result.data
    return <section className="px-4 sm:px-6 py-4 border-t border-gray-100 dark:border-white/10 space-y-2">
        <h3 className="text-base font-semibold">Improvements & client interests</h3>
        <p className="text-sm text-gray-500">{review.improvements.length} improvements · {review.saved_interest_count} saved interests{review.needs_review_count > 0 ? ` · ${review.needs_review_count} need review` : ''}</p>
        <Link href={`/manage-properties/add-properties?draft=${encodeURIComponent(propertyId)}`} className="inline-block text-sm font-medium text-[#E8730A] underline">Review details & edit interests</Link>
    </section>
}
