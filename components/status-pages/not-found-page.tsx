"use client"
import Link from 'next/link'
import Image from 'next/image'
import { useLayoutEffect, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { isAuthenticated } from '@/lib/api'
import { usePageState } from '@/common/layout/page-state'
import { StatusCard } from './status-card'
const subscribe = () => () => {}
const TITLE = 'Page not found · Viano'

export function NotFoundPage() {
    const { setNotFound } = usePageState()
    const pathname = usePathname()
    const signedIn = useSyncExternalStore(subscribe, isAuthenticated, () => false)
    const property = /^\/(manage-properties|properties)\/[^/]+\/?$/.test(pathname) || (typeof window !== 'undefined' && ['id', 'property'].some(key => new URLSearchParams(window.location.search).has(key)))
    useLayoutEffect(() => {
        setNotFound(true)
        const previousTitle = document.title
        document.title = TITLE
        return () => {
            setNotFound(false)
            // Staying on the same route sets no new title; if the next page already set its own, keep it.
            if (document.title === TITLE) document.title = previousTitle
        }
    }, [setNotFound])
    const card = <StatusCard kind={property ? 'property' : 'page'} signedIn={signedIn} />
    if (signedIn) return card
    return <div className="status-public"><header><Link href="https://viano.io" aria-label="Viano home"><Image src="/logo-mark.svg" alt="" width={30} height={30} priority /><span>viano</span></Link></header>{card}</div>
}
