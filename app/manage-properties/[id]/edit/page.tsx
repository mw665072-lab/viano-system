"use client"

import { useParams } from 'next/navigation'
import { OnboardingEditor } from '@/components/manage-properties/onboarding/editor'

/** Wins, interests and new reports stay editable after a property is confirmed. */
export default function EditPropertyPage() {
    const { id } = useParams<{ id: string }>()
    const propertyId = decodeURIComponent(id)
    return <OnboardingEditor key={propertyId} propertyId={propertyId} editing />
}
