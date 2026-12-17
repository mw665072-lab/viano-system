"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { getBrokerContext } from "@/lib/brokerages"
import { useBillingStatus } from "@/lib/dashboard-data"
import { useCapabilities } from "./capabilities"

/** The highest individual plan: nothing to upgrade to. */
export const TOP_PLAN = "elite"

/**
 * Where "Upgrade Plan" goes, the same everywhere: a brokerage admin opens the brokerage plans page,
 * other agents open Plans & billing (including brokerage-funded allocations).
 * `modal` remains null for existing callers that rendered the former picker.
 */
export function usePlanUpgrade() {
    const router = useRouter()
    const pathname = usePathname()
    const { fundingSource } = useCapabilities()
    const billing = useBillingStatus()
    const [brokerAdmin, setBrokerAdmin] = useState(false)

    // Membership is cached for the session; re-read on navigation only hits the cache.
    useEffect(() => {
        let active = true
        getBrokerContext().then(
            membership => { if (active) setBrokerAdmin(Boolean(membership?.can_manage)) },
            () => { if (active) setBrokerAdmin(false) },
        )
        return () => { active = false }
    }, [pathname])

    const brokerageFunded = fundingSource === "brokerage"
    const upgrade = () => {
        if (brokerAdmin) router.push("/broker/plans")
        else router.push("/billing")
    }

    return {
        upgrade,
        brokerAdmin,
        brokerageFunded,
        label: brokerAdmin ? "Brokerage plans" : brokerageFunded ? "Covered by brokerage" : "Upgrade Plan",
        /** On the top individual plan (and paying for it themselves): hide upgrade prompts. */
        isTopPlan: !brokerAdmin && !brokerageFunded && billing.data?.plan === TOP_PLAN,
        planName: billing.data?.plan_name ?? null,
        billing,
        modal: null,
    }
}
