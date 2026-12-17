'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { getBrokerContext, type Membership } from '@/lib/brokerages'

export function useBrokerMembership() {
  const pathname = usePathname()
  const [membership, setMembership] = useState<Membership | null>(null)
  useEffect(() => {
    let live = true
    getBrokerContext().then(value => { if (live) setMembership(value) }, () => { if (live) setMembership(null) })
    return () => { live = false }
  }, [pathname])
  return membership
}
