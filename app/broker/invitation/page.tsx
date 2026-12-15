'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { clearAuth, isAuthenticated } from '@/lib/api'
import { brokerAPI } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { brokerageDate, brokerageError, brokerageErrorCode, brokerageInitials } from '@/components/broker/broker-copy'
import s from '@/components/broker/broker-overview.module.css'

const INVITATION = '/broker/invitation'
const SIGN_IN = '/login?next=%2Fbroker%2Finvitation'
const SIGN_UP = '/signup?next=%2Fbroker%2Finvitation'
const TOKEN_KEY = 'brokerInvitationToken'

const invitationErrors: Record<string, string> = {
  invited_email_mismatch: 'Sign in with the email address that received this invitation.',
  invalid_invitation: 'This invitation has expired, was revoked, or has already been used. Ask your broker for a new link.',
  invalid_or_expired_invitation: 'This invitation has expired, was revoked, or has already been used. Ask your broker for a new link.',
  invitation_expired_or_used: 'This invitation has expired, was revoked, or has already been used. Ask your broker for a new link.',
  allocation_below_usage: 'Your current properties and drafts exceed this invitation’s allocation. Ask your broker for a larger allocation.',
  already_a_member: 'You already belong to a brokerage. Contact your current broker before joining another.',
}

function explain(error: unknown) {
  const code = brokerageErrorCode(error)
  return { code, message: invitationErrors[code] ?? brokerageError(error, 'Could not open the invitation. Try again.') }
}

export default function InvitationPage() {
  const router = useRouter()
  const [access, setAccess] = useState<{ token: string; signedIn: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [acceptError, setAcceptError] = useState<ReturnType<typeof explain> | null>(null)
  const inFlight = useRef(false)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href)
      const token = url.searchParams.get('token') ?? new URLSearchParams(url.hash.slice(1)).get('token')
      if (token !== null) {
        sessionStorage.setItem(TOKEN_KEY, token.slice(0, 100))
        window.history.replaceState(window.history.state, '', INVITATION)
      }
      setAccess({ token: sessionStorage.getItem(TOKEN_KEY) ?? '', signedIn: isAuthenticated() })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])
  const token = access?.token ?? ''
  const request = useKeyedRequest(access?.signedIn && token.length >= 20 ? token : null, () => brokerAPI.invitationPreview(token))
  const details = request.data
  const error = acceptError ?? (request.error ? explain(request.error) : null)

  async function accept() {
    if (!details || inFlight.current || error) return
    inFlight.current = true
    setBusy(true)
    try {
      await brokerAPI.accept(token)
      sessionStorage.removeItem(TOKEN_KEY)
      sessionStorage.setItem('brokerageJoined', details.name)
      router.replace('/dashboard')
    } catch (failure) {
      setAcceptError(explain(failure))
      inFlight.current = false
      setBusy(false)
    }
  }

  function switchAccount() {
    clearAuth()
    router.replace(SIGN_IN)
  }

  return <main className={s.invitationPage}>
    <Link className={s.invitationLogo} href="/" aria-label="Viano home"><Image src="/logo-dark.svg" alt="Viano" width={145} height={50} priority /></Link>
    <section className={`${s.card} ${s.invitationCard}`} aria-labelledby="invitation-title">
      <header>
        {details && <span className={s.companyTile}>{brokerageInitials(details.name)}</span>}
        <h1 id="invitation-title">You&apos;re invited to join{!details && ' a brokerage'}</h1>
        {details && <p className={s.invitationCompany}>{details.name}</p>}
      </header>
      {!access ? <p role="status">Opening invitation…</p> : token.length < 20 ?
        <p className={s.inlineError} role="alert">Open the full invitation link or ask your broker for a new one.</p> : !access.signedIn ? <>
          <p>Sign in with the email address that received the invitation, or create an account to continue.</p>
          <div className={s.dialogActions}><Link className={`${s.button} ${s.primary}`} href={SIGN_IN}>Sign in</Link><Link className={s.button} href={SIGN_UP}>Create an account</Link></div>
        </> : !details && !error ? <p role="status">Checking invitation…</p> : null}
      {details && <>
        <dl className={s.invitationDetails}><div><dt>Invited email</dt><dd>{details.email}</dd></div>
          <div><dt>Allocation</dt><dd>{details.property_limit} properties</dd></div>
          <div><dt>Expires</dt><dd>{details.expires_at ? brokerageDate(details.expires_at) : 'Unavailable'}</dd></div></dl>
        <section className={s.beforeJoin}><h2>Before you join</h2><ul>
          <li>All of your current properties will be shared with {details.name}.</li>
          <li>If you leave, the company keeps those properties.</li>
          <li>The company pays for your paid features. You can belong to one brokerage at a time.</li>
        </ul></section>
      </>}
      {error ? <div className={s.invitationError} role="alert"><p>{error.message}</p>
        {error.code === 'invited_email_mismatch' ? <div className={s.dialogActions}>
          <button className={s.button} onClick={switchAccount}>Sign in with a different account</button>
        </div> :
          error.code === 'already_a_member' ? <Link className={s.button} href="/dashboard">Go to dashboard</Link> :
          !error.code ? <button className={s.button} onClick={() => acceptError ? setAcceptError(null) : request.retry()}>Try again</button> : null}
      </div> : details && <button className={`${s.button} ${s.primary} ${s.accept}`} disabled={busy} onClick={() => void accept()}>{busy ? 'Joining…' : 'Accept and join'}</button>}
    </section>
  </main>
}
