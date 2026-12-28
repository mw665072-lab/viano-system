import { ApiError } from '@/lib/api'

export const BROKER_ADMIN_ERROR = 'This account is not a brokerage administrator.'

const errors: Record<string, string> = {
  allocation_below_usage: 'The allocation cannot be lower than the properties already in use.',
  allocation_limit_reached: 'This allocation exceeds the properties available on your plan.',
  seat_limit_reached: 'There are no seats available on this plan.',
  already_invited: 'There is already a pending invitation for this email address.',
  already_a_member: 'This account already belongs to a brokerage.',
  agent_seat_required: 'Only agents with a seat can receive a property allocation.',
  brokerage_plan_required: 'Choose a plan before inviting agents or assigning properties.',
  last_broker: 'A company needs at least one broker.',
  properties_require_reassignment: 'Reassign or store the assigned properties before removing this agent.',
  revision_conflict: 'This record changed. Refresh and review the latest details before trying again.',
  contracted_limit_below_usage: 'This plan is too small for your current seats or property usage.',
  test_activation_disabled: 'Test plans are unavailable in this environment.',
  broker_stripe_checkout_unavailable: 'Checkout is unavailable for this plan.',
  broker_stripe_checkout_processing: 'Stripe is still confirming your payment. Check your plan status in a moment.',
  broker_stripe_downgrade_unavailable: 'This subscription cannot schedule a downgrade right now.',
  broker_stripe_downgrade_scheduled: 'A downgrade is already scheduled for this subscription.',
  broker_stripe_upgrade_unavailable: 'This subscription cannot move to the selected plan. Check your current plan and payment status.',
  broker_stripe_upgrade_review_expired: 'The price review expired. Open the upgrade again for a new estimate.',
  broker_stripe_portal_required: 'Use Manage billing for your existing Stripe subscription.',
  broker_stripe_portal_unavailable: 'The billing portal is temporarily unavailable.',
  broker_stripe_price_mismatch: 'Checkout is unavailable for this plan. Try again later.',
  broker_stripe_unavailable: 'Stripe is temporarily unavailable. Try again.',
  invalid_brokerage_plan: 'This plan is no longer available. Refresh the plans and choose another.',
  invalid_configuration: 'Check the company settings and try again.',
  invitation_not_found: 'This invitation is no longer available.',
  property_not_found: 'This property is no longer available.',
  brokerage_not_found: 'Your brokerage is unavailable.',
  agent_property_limit_reached: 'The agent has reached their property allocation.',
  target_property_limit_reached: 'The receiving agent has reached their property allocation.',
  property_limit_reached: 'Your brokerage has reached its property limit.',
  active_property_conflict: 'An active record already exists for this property.',
  property_not_ready: 'This property is still processing.',
  property_not_active: 'This property is no longer active.',
  property_not_stored: 'This property is no longer stored.',
  target_billing_blocked: 'The receiving agent needs billing access before this change can proceed.',
}

export function brokerageErrorCode(error: unknown) {
  const detail = error instanceof ApiError ? error.detail : undefined
  return detail && typeof detail === 'object' && 'code' in detail && typeof detail.code === 'string' ? detail.code : ''
}

export function brokerageError(error: unknown, fallback = 'Could not complete this action. Try again.') {
  return errors[brokerageErrorCode(error)] ?? fallback
}

const blockers: Record<string, string> = {
  delivery_cleanup_pending: 'Scheduled messages awaiting cancellation',
  processing_in_progress: 'Property processing still in progress',
  onboarding_in_progress: 'Inspection processing still in progress',
  provider_outcome_pending: 'A property check needs review',
  verification_in_progress: 'A property check is finishing',
  untracked_delivery_requires_reconciliation: 'An earlier message needs review by support',
}

export function blockerLabel(code: string) {
  return blockers[code] ?? errors[code] ?? 'A pending task needs review'
}

/** The API sends UTC times without a zone; without the Z a browser reads them as local and can show the day before. */
const utc = (value: string) => new Date(value.includes('T') && !/(Z|[+-]\d\d:?\d\d)$/.test(value) ? `${value}Z` : value)

export function brokerageDate(value: string) {
  const date = utc(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''
}

/** "Today", "Yesterday", "12 days ago" for a calendar date (YYYY-MM-DD), read in the brokerage's time zone. */
export function daysAgo(value: string | null | undefined, now = new Date()) {
  if (!value) return 'No contact logged'
  const today = Date.parse(now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }))
  const days = Math.round((today - Date.parse(value.slice(0, 10))) / 86_400_000)
  if (!Number.isFinite(days)) return ''
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`
}

export function brokerageInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
}

export const operationLabel: Record<string, string> = { store: 'Storage', reassign: 'Reassignment', activate: 'Reactivation' }
