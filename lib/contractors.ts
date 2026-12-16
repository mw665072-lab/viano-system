import { ApiError, apiRequest } from './api'

export interface ContractorTrade {
  key: string
  label: string
  plural: string
  icon?: string
}

interface Evidence {
  value: boolean
  source: string | null
  checked_at: string | null
}

export interface Contractor {
  place_id: string
  name: string
  rating: number
  review_count: number
  distance_mi: number
  city: string
  phone: string
  gbp_url: string
  rank: number
  free_estimates: Evidence
  licensed: Evidence | null
  agent_feedback: null
}

export type SearchLocation = { client_id: string; property_id?: string; address?: never }
  | { address: string; client_id?: never; property_id?: never }

export interface ContractorSearch {
  search_id: string
  location: { street: string; city: string; state: string; zip: string }
  client: { id: string; full_name: string; first_name: string } | null
  trade: ContractorTrade
  radius_mi: number
  counts: { total: number; free_estimates: number; other: number }
  auto_pick: string[]
  results: Contractor[]
}

export interface ContractorShare {
  search_id: string
  client_id: string | null
  place_ids: string[]
  message: string
}

export const SEARCH_RADIUS = 25
export const SHORTLIST_LIMIT = 5

export const contractorAPI = {
  trades: () => apiRequest<ContractorTrade[]>('/api/contractors/trades'),
  search: (location: SearchLocation, trade: string) => apiRequest<ContractorSearch>('/api/contractors/search', {
    method: 'POST',
    body: JSON.stringify({ ...location, trade, radius_mi: SEARCH_RADIUS }),
  }),
  share: (share: ContractorShare) => apiRequest<{ ok: boolean }>('/api/contractors/share', {
    method: 'POST', body: JSON.stringify(share),
  }),
}

export const advertisesFreeEstimates = (contractor: Contractor) => contractor.free_estimates.value === true

export function contractorIntro(search: ContractorSearch, selected: Contractor[]) {
  const count = selected.length
  const trade = count === 1 ? search.trade.label.toLowerCase() + ' company' : search.trade.plural
  const offers = selected.every(advertisesFreeEstimates) ? ' that advertise free estimates' : ''
  return `Hi ${search.client?.first_name || 'there'}, here ${count === 1 ? 'is' : 'are'} ${count} highly rated ${trade} near ${search.location.street}${offers}. You can read homeowners’ reviews on each Google Business Profile. Let me know if you’d like help getting quotes.`
}

export function contractorEntry(contractor: Contractor, index: number) {
  const offer = advertisesFreeEstimates(contractor) ? ' · Free estimates advertised' : ''
  return `${index + 1}. ${contractor.name} · ${contractor.rating}★ (${contractor.review_count} reviews)${offer}\nReviews: ${contractor.gbp_url}`
}

export function contractorErrorCode(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return
  if (typeof error.detail === 'string') return error.detail
  if (error.detail && typeof error.detail === 'object' && 'code' in error.detail) {
    if (typeof error.detail.code === 'string') return error.detail.code
  }
}

const ERROR_MESSAGES: Record<string, string> = {
  address_not_found: 'Enter a complete street address with city, state, and ZIP code.',
  client_not_found: 'This client or property could not be found. Choose another client or enter an address.',
  property_required: 'This client has more than one property. Choose the home to search near.',
  trade_unsupported: 'This service is no longer available. Choose another service.',
  provider_unavailable: 'Contractor search is temporarily unavailable.',
  rate_limited: 'You’ve reached the daily contractor search limit. Try again tomorrow.',
  search_not_found: 'This search has expired. Search again before copying a new message.',
  invalid_selection: 'The selection could not be verified. Search again before copying a new message.',
  missing_profile_link: 'The share could not be verified against the Google profile links.',
  invalid_selection_order: 'The share could not be verified in the required free-estimates-first order.',
  invalid_request: 'Check the location, service, and contractor selection.',
}

export function contractorErrorMessage(error: unknown, fallback: string) {
  const code = contractorErrorCode(error)
  return code && Object.hasOwn(ERROR_MESSAGES, code) ? ERROR_MESSAGES[code] : fallback
}
