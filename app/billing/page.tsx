"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { Check, X } from "lucide-react"
import { billingAPI, propertyAPI, getFriendlyErrorMessage, type PlanInfo, type PlanChangePreviewResponse } from "@/lib/api"
import { useUploadQuotaData, useBillingStatus, DASHBOARD_KEYS } from "@/lib/dashboard-data"
import { fetchShared, useSharedRequest } from "@/lib/shared-request"
import { usedProperties } from "@/lib/property-quota"
import { CUSTOM_CONTACT_HREF, PLAN_PRESENTATION, planMoney, planStatus, recommendedPlan, billingDate } from "@/lib/billing-view"
import { BrokerageHelp, BrokeragePersonalPlan } from '@/components/billing/brokerage-member'
import { useBrokerMembership } from '@/lib/use-broker-membership'
import { BillingBanner } from "@/components/billing/billing-banner"
import "@/components/billing/billing.css"

function Skeleton({ current = false }: { current?: boolean }) {
  return <div className={`billing-card billing-skeleton ${current ? "billing-skeleton-current" : ""}`} aria-hidden><div /><div /><div /></div>
}

export default function BillingPage() {
  const billing = useBillingStatus()
  const membership = useBrokerMembership()
  const catalog = useSharedRequest("billing:plans", billingAPI.getPlans)
  const b = billing.data
  const plans = [...(catalog.data?.plans ?? [])].sort((a, z) => a.monthly_price - z.monthly_price)
  const [selected, setSelected] = useState<PlanInfo | null>(null)
  const [preview, setPreview] = useState<PlanChangePreviewResponse | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [pageError, setPageError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [portalBusy, setPortalBusy] = useState(false)
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const requestId = useRef(0)
  const funded = b?.funding_source === "brokerage"
  const companyQuota = useUploadQuotaData(funded).data?.brokerage_allocation
  const used = companyQuota?.used ?? (b ? usedProperties(b) : 0)
  const limit = companyQuota?.limit ?? b?.property_limit ?? 0
  const price = b?.monthly_cost ?? plans.find(p => p.slug === b?.plan)?.monthly_price
  const recommended = recommendedPlan(plans, price ?? 0)
  const next = plans.find(p => p.monthly_price > (price ?? 0) && p.property_limit > limit)
  const top = plans.at(-1)
  const badge = b ? planStatus(b) : null
  const percent = limit > 0 ? Math.min(100, used / limit * 100) : 100
  const featureNames = [...new Set(plans.flatMap(p => PLAN_PRESENTATION[p.slug]?.features ?? []))]

  useEffect(() => {
    if (selected) dialog.current?.showModal()
    else dialog.current?.close()
  }, [selected])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(timer)
  }, [toast])

  function closeDialog() { requestId.current++; setSelected(null); setPreview(null); setActionError(null) }
  async function openPortal() {
    setPortalBusy(true); setPageError(null)
    try { const result = await billingAPI.getPortalLink(); window.location.assign(result.portal_url) }
    catch (error) {
      const message = getFriendlyErrorMessage(error, "We couldn't open billing. Please try again.")
      if (dialog.current?.open) setActionError(message)
      else setPageError(message)
    }
    finally { setPortalBusy(false) }
  }
  async function selectPlan(plan: PlanInfo) {
    if (!b || checkoutPlan || busy) return
    setPageError(null)
    if (!b.has_subscription) {
      setCheckoutPlan(plan.slug)
      try { const result = await billingAPI.createCheckoutSession(plan.slug); window.location.assign(result.checkout_url) }
      catch (error) { setPageError(getFriendlyErrorMessage(error, "We couldn't open checkout. Please try again.")); setCheckoutPlan(null) }
      return
    }
    const id = ++requestId.current
    setSelected(plan); setPreview(null); setActionError(null)
    try { const result = await billingAPI.previewPlanChange(plan.slug); if (id === requestId.current) setPreview(result) }
    catch (error) { if (id === requestId.current) setActionError(getFriendlyErrorMessage(error, "We couldn't load the plan change preview. Try again or open Manage billing.")) }
  }
  async function confirm() {
    if (!preview || busy) return
    const target = preview
    setBusy(true); setActionError(null)
    try {
      const result = await billingAPI.changePlan(target.plan, target.proration_date)
      if (!result.changed) { setActionError(result.reason || "The plan was not changed. Try again or open Manage billing."); return }
      closeDialog()
      setToast(`You're on ${result.plan_name || target.plan_name}.`)
      window.dispatchEvent(new Event("viano:billing-changed"))
      await Promise.allSettled([billing.refresh(), fetchShared(DASHBOARD_KEYS.quota, propertyAPI.getBulkUploadQuota, 0)])
    } catch {
      const message = "We couldn't change your plan. Try again or open Manage billing."
      if (dialog.current?.open) setActionError(message)
      else setPageError(message)
    } finally { setBusy(false) }
  }
  const portalButton = <button className="billing-button" disabled={portalBusy} onClick={() => void openPortal()}>{portalBusy ? "Opening billing…" : "Manage billing"}</button>
  const allocation = <div className="billing-usage"><p>{funded ? <><strong>{used}</strong> of <strong>{limit}</strong> properties</> : <>Properties used <strong>{used}</strong> of <strong>{limit}</strong></>}</p><div className={`billing-track ${percent >= 100 ? "billing-full" : percent >= 90 ? "billing-near" : ""}`} role="progressbar" aria-label="Properties used" aria-valuenow={used} aria-valuemin={0} aria-valuemax={Math.max(1, limit, used)}><span style={{ width: `${percent}%` }} /></div><p className="billing-muted">{Math.max(0, limit - used)} slots left.{!funded && next ? ` ${next.name} raises your limit to ${next.property_limit}.` : ""}</p></div>

  return <div className="billing-page">
    <BillingBanner billing={b} busy={portalBusy} onPayment={() => void openPortal()} onSubscribe={() => document.getElementById("choose-plan")?.scrollIntoView({ behavior: "smooth" })} />
    {pageError && <div role="alert" className="billing-error">{pageError}</div>}
    {busy && !selected && <p role="status">Updating your plan…</p>}
    {!b ? billing.error ? <div className="billing-card billing-error" role="alert"><p>We couldn&apos;t load your current plan.</p><button className="billing-button" onClick={() => void billing.refresh().catch(() => {})}>Retry billing</button></div> : <div role="status" aria-label="Loading current plan"><Skeleton current /></div> : <section className="billing-card billing-current" aria-labelledby="current-plan-title">
      <div className="billing-current-info"><div className="billing-current-label"><p className="billing-eyebrow">Current plan</p>{!funded && badge && <span className={`billing-chip billing-${badge.tone}`}>{badge.text}</span>}</div><h2 id="current-plan-title">{funded ? "Brokerage plan · $0" : b.plan === "free" ? `Free · ${limit} properties` : <>{b.plan_name}{price != null && <> · {planMoney(price)}<span>/month</span></>}</>}</h2>{funded && b.brokerage_name && <p className="billing-muted">Funded by {b.brokerage_name}</p>}</div>
      {allocation}
      {!funded && <div className="billing-current-action">{portalButton}</div>}
      {funded && <div className="billing-broker-note"><BrokerageHelp broker={membership?.broker_name} /><BrokeragePersonalPlan billing={b} openBilling={() => void openPortal()} busy={portalBusy} /></div>}
    </section>}
    {!funded && <section aria-labelledby="choose-plan" className="billing-plans"><div className="billing-section-heading"><h2 id="choose-plan">Choose your plan</h2><p>Pick the plan that fits your portfolio. Change anytime.</p></div>
      {catalog.isLoading && !catalog.data ? <div className="billing-grid" role="status" aria-label="Loading plans">{[0, 1, 2].map(i => <Skeleton key={i} />)}</div> : catalog.error ? <div className="billing-card billing-error" role="alert"><p>We couldn&apos;t load the plans.</p><button className="billing-button" onClick={() => void catalog.refresh().catch(() => {})}>Retry plans</button></div> : !plans.length ? <div className="billing-card"><p>No plans are available right now.</p><button className="billing-button" onClick={() => void catalog.refresh().catch(() => {})}>Retry plans</button></div> : <>
        <div className="billing-grid">{plans.map((plan, index) => {
          const current = b?.plan === plan.slug
          const popular = plan.slug === recommended?.slug
          const blocked = Boolean(b && used > plan.property_limit)
          const difference = price == null ? null : plan.monthly_price - price
          const order = popular ? 0 : current ? 100 : difference != null && difference > 0 ? index + 1 : 200 + index
          const unavailable = !b || current || blocked || Boolean(checkoutPlan) || busy
          const description = current ? "This is your current plan." : blocked ? `You have ${used} properties. ${plan.name} allows ${plan.property_limit}.` : !b ? "Load your current plan to choose a plan." : checkoutPlan ? "Opening secure checkout…" : busy ? "A plan change is in progress." : null
          return <article key={plan.slug} className={`billing-card billing-plan ${current ? "billing-your-plan" : ""} ${popular ? "billing-popular" : ""}`} style={{ "--mobile-order": order } as CSSProperties} aria-labelledby={`plan-${plan.slug}`}>
            {popular && <span className="billing-popular-label">Most popular</span>}
            <div className="billing-plan-heading"><h3 id={`plan-${plan.slug}`}>{plan.name}</h3>{current && <span className="billing-chip billing-green">Your plan</span>}</div>
            <div className="billing-price"><strong>{planMoney(plan.monthly_price)}</strong><span>/month</span><span className="billing-mobile"> · {plan.property_limit} properties</span></div>
            <p className="billing-limit billing-desktop">Up to {plan.property_limit} properties</p>
            <ul className="billing-features">{(PLAN_PRESENTATION[plan.slug]?.features ?? []).map(feature => <li key={feature}><Check size={16} aria-hidden />{feature}</li>)}</ul>
            <div className="billing-plan-bottom"><button className={`billing-button ${popular && !current ? "billing-primary" : ""}`} disabled={unavailable} aria-describedby={description ? `reason-${plan.slug}` : undefined} onClick={() => void selectPlan(plan)}>{current ? "Current plan" : checkoutPlan === plan.slug ? "Opening checkout…" : `Switch to ${plan.name}`}</button>{description && <p id={`reason-${plan.slug}`} className={blocked ? "billing-danger" : "billing-muted"}>{description}</p>}{!current && difference != null && difference > 0 && <p className="billing-difference">+{planMoney(difference)}/month from your current plan</p>}</div>
          </article>
        })}<article className="billing-card billing-custom" style={{ "--mobile-order": 999 } as CSSProperties}><h3>Custom</h3>{top && <h4>Need more than {top.property_limit}?</h4>}<p>Custom plans for large teams and brokerages.</p><a href={CUSTOM_CONTACT_HREF} className="billing-button">Contact us</a></article></div>
        <div className="billing-card billing-compare billing-desktop"><table><caption>Compare plans</caption><thead><tr><th scope="col">Feature</th>{plans.map(plan => <th scope="col" key={plan.slug} className={plan.slug === recommended?.slug ? "billing-recommended-column" : ""}>{plan.name}</th>)}<th scope="col">Custom</th></tr></thead><tbody><tr><th scope="row">Monthly price</th>{plans.map(plan => <td key={plan.slug} className={plan.slug === recommended?.slug ? "billing-recommended-column" : ""}>{planMoney(plan.monthly_price)}</td>)}<td>Contact us</td></tr><tr><th scope="row">Properties</th>{plans.map(plan => <td key={plan.slug} className={plan.slug === recommended?.slug ? "billing-recommended-column" : ""}>{plan.property_limit}</td>)}<td>Contact us</td></tr>{featureNames.map(feature => <tr key={feature}><th scope="row">{feature}</th>{plans.map(plan => <td key={plan.slug}>{PLAN_PRESENTATION[plan.slug]?.features.includes(feature) ? <Check aria-label="Included" /> : <span aria-label="Not included">—</span>}</td>)}<td>Contact us</td></tr>)}</tbody></table></div>
      </>}
    </section>}
    <div className="billing-toast" role="status" aria-live="polite">{toast && <p>{toast}</p>}</div>
    <dialog ref={dialog} className="billing-dialog" aria-modal="true" aria-labelledby="billing-dialog-title" onCancel={closeDialog} onClose={() => { if (selected) closeDialog() }} onKeyDown={event => {
      if (event.key !== "Tab") return
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]')).filter(el => el.getClientRects().length > 0)
      const first = controls[0], last = controls.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }}>
      <button className="billing-dialog-close" aria-label="Close confirmation" onClick={closeDialog}><X size={20} aria-hidden /></button>
      <h2 id="billing-dialog-title">Switch to {selected?.name}?</h2>
      {selected && <p>{planMoney(selected.monthly_price)}/month{price != null ? ` instead of ${planMoney(price)}/month` : ""}.</p>}
      {!preview && !actionError && <p role="status">Loading your billing preview…</p>}
      {preview && <div className="billing-preview"><ul>{preview.lines.map((line, i) => <li key={i}><span>{line.description}</span><strong>{planMoney(line.amount / 100, line.currency)}</strong></li>)}</ul><p><strong>{preview.amount_due < 0 ? "Account credit" : "Due today"}: {planMoney(Math.abs(preview.amount_due) / 100, preview.currency)}</strong></p>{preview.next_renewal_amount != null && <p>Next renewal: {planMoney(preview.next_renewal_amount / 100, preview.currency)}{billingDate(preview.next_billing_date) ? ` on ${billingDate(preview.next_billing_date)}` : ""}.</p>}</div>}
      {actionError && <div role="alert" className="billing-error"><p>{actionError}</p>{!preview && selected && <button className="billing-button" onClick={() => void selectPlan(selected)}>Retry preview</button>}{portalButton}</div>}
      <div className="billing-dialog-actions"><button className="billing-button" onClick={closeDialog}>Cancel</button><button className="billing-button billing-primary" disabled={!preview || busy} onClick={() => void confirm()}>{busy ? "Confirming switch…" : "Confirm switch"}</button></div>{!preview && <p className="billing-muted">A billing preview is required before you can confirm.</p>}
    </dialog>
  </div>
}
