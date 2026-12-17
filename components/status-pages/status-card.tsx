"use client"
import Link from 'next/link'
import { Search, Shield } from 'lucide-react'
import { useEffect, useRef } from 'react'
import './status-pages.css'

export function StatusCard({ kind, signedIn = true }: { kind: 'shield' | 'page' | 'property'; signedIn?: boolean }) {
    const heading = useRef<HTMLHeadingElement>(null)
    const shield = kind === 'shield'
    useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [kind, signedIn])
    return <div className="status-content"><section className="status-card" aria-labelledby="status-heading">
        {shield ? <><div className="status-icon"><Shield size={32} aria-hidden="true" /></div><span className="status-beta">BETA</span></> : <div className="status-code" aria-hidden="true">404</div>}
        <h1 id="status-heading" ref={heading} tabIndex={-1}>{shield ? 'Shield is coming soon' : `We couldn't find that ${kind}`}</h1>
        <p>{shield ? "We're still building Shield. It will show up here as soon as it's ready for your account." : kind === 'property' ? 'It may have been deleted or moved to another account.' : 'The link may be out of date, or the page may have moved. Search for a client or address, or pick up where you left off.'}</p>
        {!shield && signedIn && <form action="/manage-properties" className="status-search" role="search"><Search size={18} aria-hidden="true" /><input type="search" name="q" aria-label="Search clients or addresses" placeholder="Search clients or addresses" /></form>}
        <div className="status-actions">
            <Link className="status-primary" href={signedIn ? '/dashboard' : '/login'}>{shield ? 'Back to Dashboard' : signedIn ? 'Go to Dashboard' : 'Log in'}</Link>
            <Link className="status-secondary" href={shield ? '/messages' : signedIn ? '/manage-properties' : 'https://viano.io'}>{shield ? 'Go to Messages' : signedIn ? 'Manage Properties' : 'Go to viano.io'}</Link>
        </div>
    </section></div>
}
