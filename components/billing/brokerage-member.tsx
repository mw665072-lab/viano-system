import type { BillingStatusResponse } from '@/lib/api'
import { planMoney } from '@/lib/billing-view'
import { brokerageInitials } from '@/components/broker/broker-copy'

export function BrokerageMemberCard({ company, className = '' }: { company: string; className?: string }) {
  return <div className={`flex min-w-0 items-center gap-3 rounded-xl border p-3 text-sm ${className}`}>
    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-chip-amber font-extrabold text-chip-amber-ink">{brokerageInitials(company)}</span>
    <div className="min-w-0"><p className="text-xs opacity-80">Part of</p><p className="break-words font-extrabold">{company}</p></div>
  </div>
}

export function BrokeragePersonalPlan({ billing, openBilling, busy = false }: {
  billing: BillingStatusResponse; openBilling: () => void; busy?: boolean
}) {
  const plan = billing.subscription
  if (!plan || !billing.has_subscription || !['active', 'past_due'].includes(plan.status) || !(plan.monthly_cost > 0)) return null
  return <div className="mt-4 rounded-xl border border-selected-border bg-chip-amber p-3 text-sm text-chip-amber-ink">
    <p><strong>Review your personal plan.</strong> You still pay for {plan.plan_name} ({planMoney(plan.monthly_cost)}/month). It isn&apos;t cancelled automatically now that your brokerage pays.</p>
    <button className="mt-1 min-h-11 font-bold underline focus-visible:outline-2 focus-visible:outline-primary" onClick={openBilling} disabled={busy}>
      {busy ? 'Opening billing…' : 'Manage personal plan'}
    </button>
  </div>
}

export function BrokerageHelp({ broker }: { broker?: string }) {
  return <p>Need more? Ask your broker{broker ? `, ${broker}` : ''}.</p>
}
