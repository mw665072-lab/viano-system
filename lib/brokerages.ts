import { ApiError, apiRequest, BROKER_CONTEXT_STORAGE_KEY, getCurrentUserId } from './api'

export interface Membership { brokerage_id: string; name: string; role: 'broker' | 'agent'; can_manage: boolean; agent_seat: boolean; property_limit: number }
export interface Overview { name: string; seat_limit: number; seats_reserved: number; property_limit: number; allocated_properties: number; active_properties: number; stored_properties: number; pending_properties: number; billing_policy: string }
export interface Agent { user_id: string; name: string; email: string; role: string; active: boolean; agent_seat: boolean; revision: number; property_limit: number; active_properties: number; stored_properties: number; pending_properties: number }
export interface Invitation { invitation_id: string; email: string; expires_at: string; property_limit: number }
export interface BrokerProperty { property_id: string; name: string; address: string; client_name: string | null; user_id: string; status: string; revision: number }
export interface AuditEvent { event_id?: string; actor_id: string; action: string; subject_id?: string; date?: string; created_at?: string; details: Record<string, unknown> }
export interface PropertyDetail extends BrokerProperty { read_only: boolean; documents: { document_id: string; name: string; type: string }[]; systems: { system_id: string; system_type: string; mfg_year: number | null; age_at_inspection: number | null }[]; improvements: { category: string; work_type: string; installed_year: number | null }[]; interests: { label: string | null; node_id: string | null }[]; contacts: { actor_id: string; date: string; title: string | null }[]; celebrations: { date: string; text: string }[]; history: AuditEvent[] }
export interface Operation { operation_id: string; action: string; state: string; property_ids: string[]; target_user_id: string | null; blockers: { code: string; count: number }[]; created_at: string }
export type Action = 'store' | 'activate' | 'reassign'
export interface Preview { action: Action; target_user_id: string | null; properties: { property_id: string; name: string; source_user_id: string; status: string; revision: number }[]; blockers: { code: string; count: number }[]; history_preserved: boolean }
export interface Removal { user_id: string; revision: number; properties: BrokerProperty[]; total_properties: number; pending_target_operations: string[]; can_remove: boolean }

const root = (id: string) => `/api/brokerages/${encodeURIComponent(id)}`
const post = <T>(url: string, body: unknown = {}) => apiRequest<T>(url, { method: 'POST', body: JSON.stringify(body) })
export interface BrokeragePlan { slug: string; name: string; monthly_price_cents: number; seats: number; properties: number }
export interface BrokerageBilling { test_mode: boolean; plans: BrokeragePlan[]; subscription: null | { plan: string | null; status: string; active: boolean; mode: string; monthly_price_cents: number; current_period_end: string | null; cancel_at_period_end: boolean; revision: number }; quotes: { request_id: string; seats: number; properties: number; notes: string; status: string }[] }
export const brokerAPI = {
  billing: (id: string) => apiRequest<BrokerageBilling>(`${root(id)}/billing`),
  activateTestPlan: (id: string, plan: string, expected_revision: number) => post<BrokerageBilling>(`${root(id)}/billing/test-activate`, { plan, expected_revision }),
  cancelPlan: (id: string, expected_revision: number) => post<BrokerageBilling>(`${root(id)}/billing/cancel`, { expected_revision }),
  requestQuote: (id: string, seats: number, properties: number, notes: string) => post<{ request_id: string; status: string }>(`${root(id)}/billing/quote`, { seats, properties, notes }),
  register: (name: string) => post<{ membership: Membership }>('/api/brokerages/register', { name }).finally(clearBrokerContext),
  me: () => apiRequest<{ membership: Membership | null }>('/api/brokerages/me'),
  overview: (id: string) => apiRequest<Overview>(`${root(id)}/overview`),
  agents: (id: string, offset = 0) => apiRequest<{ items: Agent[]; invitations: Invitation[] }>(`${root(id)}/agents?offset=${offset}&limit=50`),
  invite: (id: string, email: string, property_limit: number) => post<{ token: string; expires_at: string }>(`${root(id)}/invitations`, { email, property_limit }),
  revoke: (id: string, invitation: string) => post(`${root(id)}/invitations/${encodeURIComponent(invitation)}/revoke`),
  accept: (token: string) => post<{ membership: Membership }>('/api/brokerages/invitations/accept', { token }).finally(clearBrokerContext),
  invitationPreview: (token: string) => post<{ name: string; email: string; property_limit: number }>('/api/brokerages/invitations/preview', { token }),
  allocation: (id: string, agent: Agent, property_limit: number) => apiRequest(`${root(id)}/agents/${encodeURIComponent(agent.user_id)}/allocation`, { method: 'PATCH', body: JSON.stringify({ expected_revision: agent.revision, property_limit }) }),
  removalPreview: (id: string, target: string) => post<Removal>(`${root(id)}/agents/${encodeURIComponent(target)}/removal-preview`),
  remove: (id: string, preview: Removal) => post(`${root(id)}/agents/${encodeURIComponent(preview.user_id)}/remove`, { expected_revision: preview.revision }),
  candidates: (id: string) => apiRequest<{ items: { property_id: string; name: string; address: string }[] }>(`${root(id)}/enrollment-candidates`),
  enroll: (id: string, property_ids: string[], consent: boolean) => post(`${root(id)}/property-enrollments`, { property_ids, consent }),
  properties: (id: string, state = '', search = '', agent = '', offset = 0) => {
    const query = new URLSearchParams({ offset: String(offset), limit: '50' });
    if (state) query.set('state', state)
    if (search) query.set('search', search)
    if (agent) query.set('agent', agent)
    return apiRequest<{ items: BrokerProperty[]; total: number }>(`${root(id)}/properties?${query}`)
  },
  detail: (id: string, property: string) => apiRequest<PropertyDetail>(`${root(id)}/properties/${encodeURIComponent(property)}`),
  documentLink: (id: string, property: string, document: string) => post<{ url: string }>(`${root(id)}/properties/${encodeURIComponent(property)}/documents/${encodeURIComponent(document)}/link`),
  preview: (id: string, action: Action, property_ids: string[], target_user_id: string | null) => post<Preview>(`${root(id)}/operation-preview`, { action, property_ids, target_user_id }),
  operate: (id: string, preview: Preview, reason: string, idempotency_key: string) => post<Operation>(`${root(id)}/operations`, { action: preview.action, target_user_id: preview.target_user_id, revisions: Object.fromEntries(preview.properties.map(p => [p.property_id, p.revision])), reason, idempotency_key }),
  operations: (id: string, offset = 0) => apiRequest<{ items: Operation[] }>(`${root(id)}/operations?offset=${offset}`),
  retry: (id: string, operation: string) => post<Operation>(`${root(id)}/operations/${encodeURIComponent(operation)}/retry`),
  audit: (id: string, offset = 0) => apiRequest<{ items: AuditEvent[] }>(`${root(id)}/audit?offset=${offset}`),
}

/**
 * The signed-in user's brokerage membership for the app shell (sidebar nav, upgrade button).
 *
 * A regular agent has no brokerage, and the backend answers 404 (no membership, or brokerage
 * management turned off). That is a normal answer here: it resolves to `null` without throwing or
 * logging, and is never retried. The answer is fetched once per user per browser session (shared
 * by every caller, including StrictMode's second effect run) instead of on every page.
 *
 * The role from /api/auth/user/me can't tell an invited brokerage agent from an independent one
 * (both are "Realtor"), so the lookup itself has to stay. Brokerage pages call brokerAPI.me()
 * directly because they need the real error.
 */
const BROKER_CONTEXT_MAX_AGE_MS = 15 * 60 * 1000
let brokerContext: { userId: string; promise: Promise<Membership | null> } | null = null

export function getBrokerContext(): Promise<Membership | null> {
  const userId = getCurrentUserId()
  if (!userId) return Promise.resolve(null)
  if (brokerContext?.userId === userId) return brokerContext.promise

  try {
    const stored = JSON.parse(sessionStorage.getItem(BROKER_CONTEXT_STORAGE_KEY) ?? 'null') as { userId: string; at: number; membership: Membership | null } | null
    if (stored?.userId === userId && Date.now() - stored.at < BROKER_CONTEXT_MAX_AGE_MS) {
      const promise = Promise.resolve(stored.membership)
      brokerContext = { userId, promise }
      return promise
    }
  } catch { /* unreadable cache: ask the server */ }

  const promise = brokerAPI.me().then(
    result => result.membership ?? null,
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 404) return null
      // Unknown (network, 5xx): show no brokerage now, ask again next time.
      if (brokerContext?.promise === promise) brokerContext = null
      throw error
    },
  ).then(membership => {
    try { sessionStorage.setItem(BROKER_CONTEXT_STORAGE_KEY, JSON.stringify({ userId, at: Date.now(), membership })) } catch { /* storage full or blocked */ }
    return membership
  })
  brokerContext = { userId, promise }
  return promise
}

/** Forget the cached membership (after joining or creating a brokerage, or signing out). */
export function clearBrokerContext() {
  brokerContext = null
  try { sessionStorage.removeItem(BROKER_CONTEXT_STORAGE_KEY) } catch { /* storage unavailable */ }
}
