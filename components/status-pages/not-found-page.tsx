"use client"
import Link from 'next/link'
import Image from 'next/image'
import { useLayoutEffect, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { isAuthenticated } from '@/lib/api'
import { usePageState } from '@/common/layout/page-state'
import { StatusCard } from './status-card'
const subscribe = () => () => {}

export function NotFoundPage() {
    const { setNotFound } = usePageState()
    const pathname = usePathname()
    const signedIn = useSyncExternalStore(subscribe, isAuthenticated, () => false)
    const property = /^\/(manage-properties|properties)\/[^/]+\/?$/.test(pathname) || (typeof window !== 'undefined' && ['id', 'property'].some(key => new URLSearchParams(window.location.search).has(key)))
    useLayoutEffect(() => {
        setNotFound(true)
        document.title = 'Page not found · Viano'
        return () => setNotFound(false)
    }, [setNotFound])
    const card = <StatusCard kind={property ? 'property' : 'page'} signedIn={signedIn} />
    if (signedIn) return card
    return <div className="status-public"><header><Link href="https://viano.io" aria-label="Viano home"><Image src="/logo-mark.svg" alt="" width={30} height={30} priority /><span>viano</span></Link></header>{card}</div>
}
