'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { brokerAPI, type BrokerageBilling, type BrokeragePlan } from '@/lib/brokerages'
import { SignupProgress } from '@/components/auth/signup-fields'
import { BROKER_STEPS } from '@/components/auth/broker-signup-state'
import { brokerageDate, brokerageError, brokerageErrorCode } from './broker-copy'
import { PortfolioError } from './broker-portfolio-ui'
import { useBrokerWorkspace } from './broker-shell'
import { BrokerDialog, LimitRow } from './broker-ui'
import s from './broker-overview.module.css'
import p from './broker-billing.module.css'
import { BrokerPlansSkeleton } from '@/components/skeletons/broker'

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
const cost = (cents: number) => currency.format(cents / 100)
type Confirmation = { plan: BrokeragePlan; revision: number } | { plan: null; revision: number }

export default function BrokerPlans({ bid, onboarding = false, checkoutResult }: { bid: string; onboarding?: boolean; checkoutResult?: string }) {
  const { billingRequest, overviewRequest } = useBrokerWorkspace()
  const router = useRouter()
  const [downgradeReview, setDowngradeReview] = useState<{ plan: BrokeragePlan; revision: number } | null>(null)
  const [scheduledResponse, setScheduledResponse] = useState<BrokerageBilling | null>(null)
  const [upgradeReview, setUpgradeReview] = useState<{ plan: BrokeragePlan; revision: number; date: number; amount: number } | null>(null)
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<Confirmation | null>(null)
  const [optimistic, setOptimistic] = useState<BrokerageBilling['subscription']>(null)
  const [seats, setSeats] = useState('30')
  const [properties, setProperties] = useState('600')
  const [notes, setNotes] = useState('')
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [error, setError] = useState('')
  const [stripeError, setStripeError] = useState('')
  const [notice, setNotice] = useState('')
  const locked = useRef(false)
  const overview = overviewRequest.data
  const data = billingRequest.data
  const sub = optimistic && optimistic.revision > (data?.subscription?.revision ?? 0) ? optimistic : data?.subscription
  const scheduled = scheduledResponse && (scheduledResponse.subscription?.revision ?? 0) > (data?.subscription?.revision ?? 0)
    ? scheduledResponse.scheduled_change : data?.scheduled_change
  const current = sub?.plan
  const end = sub?.current_period_end ? brokerageDate(sub.current_period_end) : ''
  const chosen = data?.plans.find(plan => plan.slug === current)
  const stripePlan = sub?.mode === 'stripe' || sub?.mode === 'stripe_test'
  const stripeSubscriptionOpen = stripePlan && sub.status !== 'canceled' && sub.status !== 'incomplete_expired'
  const [checkingPayment, setCheckingPayment] = useState(false)
  const checkingRef = useRef(false)
  const awaitingCheckout = checkoutResult === 'success' && !(stripePlan && sub.active)
  const { refresh: refreshBilling } = billingRequest
  const billingLoaded = Boolean(data)

  const checkPayment = useCallback(async () => {
    if (checkingRef.current) return
    checkingRef.current = true
    setCheckingPayment(true)
    setStripeError('')
    try {
      const response = await brokerAPI.syncCheckout(bid)
      setOptimistic(response.subscription)
      window.dispatchEvent(new Event('viano:billing-changed'))
    } catch (failure) {
      setStripeError(brokerageError(failure, 'Could not check payment. Try again.'))
    } finally {
      checkingRef.current = false
      setCheckingPayment(false)
    }
  }, [bid])

  useEffect(() => {
    if (awaitingCheckout && billingLoaded) {
      const timer = window.setTimeout(() => void checkPayment(), 0)
      return () => window.clearTimeout(timer)
    }
  }, [awaitingCheckout, billingLoaded, checkPayment])

  async function openStripe(plan?: BrokeragePlan) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setStripeError('')
    try {
      if (plan) {
        const response = await brokerAPI.checkout(bid, plan.slug, sub?.revision ?? 0)
        if ('checkout_url' in response) {
          window.location.assign(response.checkout_url)
        } else {
          setOptimistic(response.billing.subscription)
          setNotice('Payment confirmed. Your brokerage plan is active.')
          window.dispatchEvent(new Event('viano:billing-changed'))
          locked.current = false
          setBusy(false)
        }
      } else {
        const { portal_url } = await brokerAPI.portal(bid)
        window.location.assign(portal_url)
      }
    } catch (failure) {
      setStripeError(brokerageError(failure, 'Could not open Stripe. Try again.'))
      refreshBilling()
      locked.current = false
      setBusy(false)
    }
  }
  const openQuote = quoteOpen || !!data?.quotes.some(quote => quote.status === 'requested')

  async function saveDowngrade() {
    if (!downgradeReview || locked.current) return
    locked.current = true
    setBusy(true)
    setActionError('')
    try {
      const result = await brokerAPI.downgrade(bid, downgradeReview.plan.slug, downgradeReview.revision)
      setScheduledResponse(result)
      setDowngradeReview(null)
      window.dispatchEvent(new Event('viano:billing-changed'))
    } catch (failure) {
      setActionError(brokerageError(failure, 'Could not schedule the downgrade. Try again.'))
      refreshBilling()
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  async function upgradeStripe(plan: BrokeragePlan, review?: NonNullable<typeof upgradeReview>) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setStripeError('')
    setActionError('')
    const revision = review?.revision ?? sub?.revision ?? 0
    try {
      const result = await brokerAPI.upgrade(bid, plan.slug, revision, review?.date)
      if ('amount_due' in result) {
        setUpgradeReview({ plan, revision, date: result.proration_date, amount: result.amount_due })
      } else {
        setUpgradeReview(null)
        if ('payment_pending' in result) {
          setPaymentUrl(result.payment_url)
          setNotice('Stripe is waiting for the upgrade payment. Your current plan remains active.')
        } else {
          setOptimistic(result.billing.subscription)
          setPaymentUrl(null)
          setNotice(result.billing.subscription?.plan === plan.slug ? `Upgraded to ${plan.name}.` : 'Your Stripe subscription was refreshed. Review the current plan before trying again.')
          window.dispatchEvent(new Event('viano:billing-changed'))
        }
      }
    } catch (failure) {
      const code = brokerageErrorCode(failure)
      if (code === 'broker_stripe_upgrade_review_expired' || code === 'revision_conflict') {
        setUpgradeReview(null)
        setStripeError(brokerageError(failure))
        refreshBilling()
      } else if (review) setActionError(brokerageError(failure))
      else setStripeError(brokerageError(failure))
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  async function saveConfirmation() {
    if (!confirm || locked.current) return
    locked.current = true
    setBusy(true)
    setActionError('')
    try {
      const response = confirm.plan ? await brokerAPI.activateTestPlan(bid, confirm.plan.slug, confirm.revision)
        : await brokerAPI.cancelPlan(bid, confirm.revision)
      setOptimistic(response.subscription)
      setConfirm(null)
      setNotice(confirm.plan ? 'Test plan activated. You can now invite your agents.' : 'Cancellation recorded. Access remains until the end of the current period.')
      window.dispatchEvent(new Event('viano:billing-changed'))
      if (onboarding && confirm.plan) router.replace('/broker')
    } catch (failure) {
      const code = brokerageErrorCode(failure)
      setActionError(code === 'allocation_below_usage' ? 'Increase agent allocations to cover their existing properties and drafts before activating company billing.' : brokerageError(failure))
      if (code === 'revision_conflict') billingRequest.refresh()
      overviewRequest.refresh()
    } finally { locked.current = false; setBusy(false) }
  }

  async function submitQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked.current || openQuote) return
    locked.current = true
    setBusy(true)
    setError('')
    try {
      await brokerAPI.requestQuote(bid, Number(seats), Number(properties), notes.trim())
      setQuoteOpen(true)
      setNotice('Custom plan request saved for review.')
      billingRequest.refresh()
    } catch (failure) { setError(brokerageError(failure, 'Could not request a quote. Try again.')) }
    finally { locked.current = false; setBusy(false) }
  }
  if (!data && billingRequest.error) return <PortfolioError retry={billingRequest.retry}>Plans could not be loaded.</PortfolioError>
  if (!data) return <BrokerPlansSkeleton />

  const plans = [...data.plans].sort((a, b) => a.monthly_price_cents - b.monthly_price_cents)
  const reserved = overview?.seats_reserved ?? 0
  const allocated = overview?.allocated_properties ?? 0
  const committed = Math.max(allocated, (overview?.active_properties ?? 0) + (overview?.pending_properties ?? 0))

  return <>
    {onboarding && !sub?.active && <section className={`${s.card} ${p.card}`}><SignupProgress labels={BROKER_STEPS} step={3} /><p>Choose a plan to get started.</p></section>}
    {data.test_mode && <div className={p.notice}><strong>Test mode.</strong> No card is taken and plans last 30 days without renewing. Switching plans doesn&apos;t extend the end date.</div>}
    {!data.test_mode && data.stripe_test_mode && (stripePlan || plans.some(plan => plan.stripe_checkout)) && <p className={p.notice}>Stripe test mode. Use a Stripe test card.</p>}
    {checkoutResult === 'success' && (awaitingCheckout
      ? <div className={p.notice} role="status">Waiting for Stripe to confirm your payment. <button className={s.button} type="button" disabled={checkingPayment} onClick={() => void checkPayment()}>{checkingPayment ? 'Checking status…' : 'Check status'}</button></div>
      : <p className={p.notice} role="status">Payment confirmed. Your brokerage plan is active.</p>)}
    {checkoutResult === 'canceled' && <p className={p.notice} role="status">Checkout was canceled. You can resume it from Plans.</p>}
    {overviewRequest.error && <PortfolioError retry={overviewRequest.retry}>Could not load brokerage usage.</PortfolioError>}
    <section className={`${s.card} ${p.card}`} aria-labelledby="broker-current-plan">
      <h2 id="broker-current-plan">Current plan</h2>
      {sub?.plan ? <>
        <div className={p.planHeading}><p>{chosen?.name ?? sub.plan} · {cost(sub.monthly_price_cents ?? chosen?.monthly_price_cents ?? 0)}/month</p>
          <span className={`${s.chip} ${sub.cancel_at_period_end ? s.amber : sub.active ? s.green : s.stored}`}>
            {sub.active && sub.cancel_at_period_end && end ? `Cancels ${end}` : sub.active ? 'Active' : 'Inactive'}
          </span></div>
        {end && <p className={s.muted}>{stripePlan && sub.active && !sub.cancel_at_period_end ? 'Renews' : 'Ends'} {end}{sub.mode === 'test' && " · test plans don't renew"}</p>}
      </> : <p className={s.muted}>No plan yet</p>}
      {overview && <div className={p.usageGrid}><LimitRow label="Seats" used={reserved} limit={overview.seat_limit} />
        <LimitRow label="Active properties" used={overview.active_properties + overview.pending_properties} limit={overview.property_limit} />
        <LimitRow label="Allocated to agents" used={allocated} limit={overview.property_limit} /></div>}
      {overview && <p className={s.muted}>{overview.billing_policy === 'brokerage_funded' ? 'Your brokerage pays for every agent seat. ' : 'Each agent pays for their own Viano plan. '}Stored properties do not count toward the property limit.</p>}
      {scheduled && <p role="status">Changes to {scheduled.name} on {brokerageDate(scheduled.effective_at)}.</p>}
      {data.stripe_portal && <button className={s.button} type="button" disabled={busy} onClick={() => void openStripe()}>Manage billing</button>}
      {stripeError && <PortfolioError>{stripeError}</PortfolioError>}
      {sub?.mode === 'test' && sub.active && !sub.cancel_at_period_end && <button className={p.cancel} disabled={busy} onClick={() => { setActionError(''); setConfirm({ plan: null, revision: sub.revision }) }}>Cancel at period end</button>}
    </section>
    <section className={p.plansHeading}><h2>Plans</h2><p className={s.muted}>Upgrades start right away. A move to a smaller plan starts at your next renewal.</p></section>
    <section className={p.catalog} aria-label="Available plans">{plans.map(plan => {
      const selected = Boolean(sub?.active && plan.slug === current)
      const canUpgrade = Boolean(plan.stripe_checkout && stripePlan && sub.active && !sub.cancel_at_period_end && !scheduled
        && plan.monthly_price_cents > sub.monthly_price_cents)
      const canDowngrade = Boolean(plan.stripe_checkout && stripePlan && sub.active && !sub.cancel_at_period_end && !scheduled
        && plan.monthly_price_cents < sub.monthly_price_cents)
      const canCheckout = Boolean(plan.stripe_checkout && !stripeSubscriptionOpen && !awaitingCheckout)
      const tooSmall = !!overview && (reserved > plan.seats || committed > plan.properties)
      return <article key={plan.slug} className={`${s.card} ${p.card} ${selected ? p.selected : ''}`}>
        <h2>{plan.name}</h2><p className={p.price}>{cost(plan.monthly_price_cents)}<span>/month</span></p>
        <p>{plan.seats} seats · {plan.properties} properties</p>
        {data.test_mode && <span className={`${s.chip} ${s.amber}`}>Test plan — no payment</span>}
        {selected ? <p className={`${p.planStatus} ${p.currentStatus}`}>Current plan</p>
          : scheduled?.slug === plan.slug ? <p className={p.planStatus}>Downgrade scheduled</p>
          : <button className={`${s.button} ${!tooSmall && (canCheckout || canUpgrade || canDowngrade || data.test_mode) ? s.primary : ''}`} disabled={tooSmall || busy || !overview || !!overviewRequest.error || (!canCheckout && !canUpgrade && !canDowngrade && !data.test_mode)}
          onClick={() => {
            if (canDowngrade) {
              setActionError('')
              setDowngradeReview({ plan, revision: sub?.revision ?? 0 })
            } else if (canUpgrade) void upgradeStripe(plan)
            else if (canCheckout) void openStripe(plan)
            else { setActionError(''); setConfirm({ plan, revision: sub?.revision ?? 0 }) }
          }}>
          {tooSmall ? 'Too small for your team' : canUpgrade ? `Upgrade to ${plan.name}` : canDowngrade ? `Schedule downgrade to ${plan.name}` : canCheckout ? `Subscribe to ${plan.name}` : data.test_mode ? `Switch to ${plan.name}` : 'Checkout unavailable'}
        </button>}
        {tooSmall && !selected && <p className={p.danger}>You have {reserved} {reserved === 1 ? 'seat' : 'seats'} in use and {allocated} {allocated === 1 ? 'property' : 'properties'} allocated. {plan.name} allows {plan.seats} seats and {plan.properties} properties.
          {allocated <= plan.properties && committed > plan.properties && ` ${committed} active or pending properties also count toward the limit.`}</p>}
      </article>
    })}</section>
    <section className={`${s.card} ${p.card}`} aria-labelledby="broker-quote">
      <h2 id="broker-quote">Need more room?</h2>
      <p className={s.muted}>Tell us what your brokerage needs. A request does not change your plan.</p>
      {openQuote && <p className={p.notice}>One request can be open at a time.</p>}
      <form onSubmit={submitQuote}><fieldset disabled={busy || openQuote} className={p.quote}>
        <label>Agent seats<input className={s.input} type="number" min={1} max={100000} required value={seats} onChange={e => setSeats(e.target.value)} /></label>
        <label>Properties<input className={s.input} type="number" min={1} max={1000000} required value={properties} onChange={e => setProperties(e.target.value)} /></label>
        <label className={p.notes}>Notes<textarea className={s.input} maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} rows={3} /></label>
        <button className={`${s.button} ${s.primary}`}>Request a quote</button>
      </fieldset></form>
      {error && <PortfolioError>{error}</PortfolioError>}
    </section>
    {!!data.quotes.length && <section className={`${s.card} ${p.card}`} aria-label="Quote requests"><h2>Quote requests</h2>
      <ul className={p.requests}>{data.quotes.map(quote => <li key={quote.request_id}><strong>{quote.seats} seats · {quote.properties} properties</strong>
        <span className={`${s.chip} ${quote.status === 'requested' ? s.amber : s.stored}`}>{quote.status === 'requested' ? 'Requested' : 'Reviewed'}</span>
        <p className={s.muted}>{quote.created_at && <time dateTime={quote.created_at}>{brokerageDate(quote.created_at)}</time>}{quote.status === 'requested' && <>{quote.created_at && ' · '}We&apos;ll be in touch.</>}</p></li>)}</ul>
    </section>}
    {notice && <p role="status" className={s.muted}>{notice}</p>}
    {paymentUrl && <p><a className={s.button} href={paymentUrl}>Complete upgrade payment in Stripe</a></p>}
    {downgradeReview && <BrokerDialog title={`Downgrade to ${downgradeReview.plan.name}?`} onClose={() => { if (!busy) setDowngradeReview(null) }}>
      <p>Your current plan stays active through {end || 'the end of this billing period'}. Your subscription then renews at {cost(downgradeReview.plan.monthly_price_cents)}/month with {downgradeReview.plan.seats} seats and {downgradeReview.plan.properties} properties.</p>
      {actionError && <PortfolioError>{actionError}</PortfolioError>}
      <div className={s.dialogActions}>
        <button className={s.button} disabled={busy} onClick={() => setDowngradeReview(null)}>Back</button>
        <button className={`${s.button} ${s.primary}`} disabled={busy || sub?.revision !== downgradeReview.revision} onClick={() => void saveDowngrade()}>
          {busy ? 'Scheduling…' : 'Confirm downgrade'}
        </button>
      </div>
    </BrokerDialog>}
    {upgradeReview && <BrokerDialog title={`Upgrade to ${upgradeReview.plan.name}?`} onClose={() => { if (!busy) setUpgradeReview(null) }}>
      <p>Stripe estimates {cost(upgradeReview.amount)} due today for the remaining billing period. Your new rate will be {cost(upgradeReview.plan.monthly_price_cents)}/month.</p>
      {data.stripe_test_mode && <p>This upgrade uses Stripe Test mode.</p>}
      {actionError && <PortfolioError>{actionError}</PortfolioError>}
      <div className={s.dialogActions}>
        <button className={s.button} disabled={busy} onClick={() => setUpgradeReview(null)}>Back</button>
        <button className={`${s.button} ${s.primary}`} disabled={busy} onClick={() => void upgradeStripe(upgradeReview.plan, upgradeReview)}>
          {busy ? 'Updating…' : 'Confirm upgrade'}
        </button>
      </div>
    </BrokerDialog>}
    {confirm && <BrokerDialog title={confirm.plan ? `Switch to ${confirm.plan.name}?` : 'Cancel at period end?'} onClose={() => { if (!busy) setConfirm(null) }}>
      <p>{confirm.plan ? 'No payment will be taken. Switching plans keeps the current end date on an active test plan.' : end ? `Your brokerage keeps its current access through ${end}.` : 'Your brokerage keeps its current access until the end of the period.'}</p>
      {actionError && <PortfolioError>{actionError}</PortfolioError>}
      <div className={s.dialogActions}><button className={s.button} disabled={busy} onClick={() => setConfirm(null)}>{confirm.plan ? 'Back' : 'Keep plan'}</button>
        <button className={`${s.button} ${confirm.plan ? s.primary : s.danger}`} disabled={busy || (sub?.revision ?? 0) !== confirm.revision}
          onClick={() => void saveConfirmation()}>{busy ? 'Saving…' : confirm.plan ? 'Confirm test activation' : 'Confirm cancellation'}</button></div>
    </BrokerDialog>}
  </>
}
