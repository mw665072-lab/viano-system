import { apiRequest } from './api'

export interface ReconnectionOverview {
  automatic: boolean;
  max_gap_months: number;
  reviewed_calendar_year: number;
  fallback_enabled: boolean;
  coverage_over_cap: boolean;
  events_enabled: boolean;
  items: {
    item_id: string; property_id: string; homeowner: string; address: string;
    scheduled_on: string; title: string; deadline: string;
    source: 'celebration' | 'event' | 'check_in'; matched_interest: string | null;
    source_url: string | null; event_date: string | null; annual_cap_exception: boolean;
  }[];
}

export const reconnectionAPI = {
  overview: () => apiRequest<ReconnectionOverview>('/api/outreach/reconnections'),
}
