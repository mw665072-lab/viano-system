"use client"

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { AddPropertySkeleton } from '@/components/skeletons/pages'
import { OnboardingStart } from '@/components/manage-properties/onboarding/start'
import { OnboardingEditor } from '@/components/manage-properties/onboarding/editor'

function AddPropertyFlow() {
    const propertyId = useSearchParams().get('draft')
    return propertyId ? <OnboardingEditor key={propertyId} propertyId={propertyId} /> : <OnboardingStart />
}

export default function AddPropertyPage() {
    return <Suspense fallback={<AddPropertySkeleton />}><AddPropertyFlow /></Suspense>
}
