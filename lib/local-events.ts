import { apiRequest } from "./api"

export interface LocalEvent {
  candidate_id: string
  source: "ticketmaster" | "openai_web"
  name: string
  date: string
  time: string
  venue: string
  address: string
  url: string
  distance_miles: number
  matched_interests: string[]
}

export interface EventDiscovery {
  status: "disabled" | "contacted" | "too_early" | "ready" | "stale" | "not_searched" | "unavailable"
  scheduled_on?: string
  available_on?: string
  start_date?: string
  end_date?: string
  radius_miles?: number
  search_id?: string | null
  has_selection?: boolean
  candidates: LocalEvent[]
  selected?: LocalEvent | null
  providers?: Record<string, string>
}

export const localEventsAPI = {
  search: (itemId: string, radius: number) => apiRequest<EventDiscovery>(`/api/outreach/items/${encodeURIComponent(itemId)}/events/search`, {
    method: "POST", body: JSON.stringify({ radius_miles: radius }),
  }),
  select: (itemId: string, searchId: string, candidateId: string | null, reviewed: boolean) =>
    apiRequest<EventDiscovery>(`/api/outreach/items/${encodeURIComponent(itemId)}/events/select`, {
      method: "POST", body: JSON.stringify({ search_id: searchId, candidate_id: candidateId, reviewed }),
    }),
}
