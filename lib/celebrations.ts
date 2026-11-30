import { apiRequest } from './api'

export interface CelebrationPlan {
  plan_id: string; client_id: string; item_id: string | null; property_id: string | null;
  observance_id: string; title: string; starts_on: string; ends_on: string;
  node_id: string; matched_interest: string; status: 'planned' | 'contacted' | 'skipped' | 'expired' | 'unavailable';
  revision: number; text: string; contacted_on: string | null; catalog_version: string;
}
export interface CelebrationCandidate {
  observance_id: string; title: string; starts_on: string; ends_on: string;
  property_id: string; node_id: string; matched_interest: string; sample_text: string;
}
export interface CelebrationOverview {
  clients: { client_id: string; name: string }[];
  properties: { property_id: string; name: string; address: string; client_id: string | null }[];
}
export interface CelebrationPlanner {
  client_id: string; name: string; year: number; reviewed_year: number; catalog_version: string;
  remaining_celebrations: number; remaining_touchpoints: number;
  candidates: CelebrationCandidate[]; plans: CelebrationPlan[];
}
export const celebrationAPI = {
  overview: () => apiRequest<CelebrationOverview>('/api/celebrations'),
  link: (name: string, property_ids: string[], client_id?: string) => apiRequest<{ client_id: string }>('/api/celebrations/clients', {
    method: 'POST', body: JSON.stringify({ name, property_ids, client_id }),
  }),
  planner: (id: string, year = 2027) => apiRequest<CelebrationPlanner>(`/api/celebrations/clients/${encodeURIComponent(id)}?year=${year}`),
  plan: (client_id: string, candidate: CelebrationCandidate, text: string, year = 2027) => apiRequest<CelebrationPlan>('/api/celebrations/plans', {
    method: 'POST', body: JSON.stringify({ client_id, property_id: candidate.property_id,
      observance_id: candidate.observance_id, node_id: candidate.node_id, year, text }),
  }),
  edit: (plan: CelebrationPlan, text: string, skip = false) => apiRequest<CelebrationPlan>(`/api/celebrations/plans/${encodeURIComponent(plan.plan_id)}`, {
    method: 'PATCH', body: JSON.stringify({ expected_revision: plan.revision, text, skip }),
  }),
}
