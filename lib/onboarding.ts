/** Input contracts intentionally exclude server-owned metadata. */
export type DocumentKind = 'home_inspection' | '4point'
export interface Identity {
    client_name: string | null; address: string | null; city: string | null; state: string | null; zip_code: string | null;
    inspection_date: string | null; last_sale_price: number | null; last_sale_date: string | null;
}
export interface ReviewedSystem {
    system_key: string; system_type: string; name: string; brand: string;
    age_at_inspection: number | null; source_document_id?: string | null;
    // Inspection facts from extraction; round-tripped unchanged.
    mfg_year?: number | null; inspection_condition?: string | null; inspection_status?: string | null;
    age_basis?: string | null; extraction_details?: Record<string, unknown> | null;
}
export interface Improvement {
    improvement_id?: string | null;
    category: 'roof' | 'hvac' | 'water_heater' | 'electrical' | 'plumbing' | 'pool_equipment' | 'appliances' | 'windows' | 'solar' | 'other';
    work_type: 'replacement' | 'repair' | 'maintenance' | 'unknown';
    scope?: 'full' | 'partial' | null; system_key?: string | null; installed_year?: number | null;
    roof_type?: 'shingle' | 'tile' | 'metal' | 'other' | null; description?: string | null; notes?: string | null;
    estimated_value?: string | number | null; currency?: 'USD'; claimed_added_useful_life_years?: number | null;
    source_document_id?: string | null;
}
export interface Credits { status: 'unanswered' | 'selected' | 'none' | 'unsure'; types: ('seller_credit' | 'repair_credit')[] }
export interface Interest {
    category_id: string; node_id?: string | null; custom_text?: string | null; parent_id?: string | null;
    affiliation?: 'alumni' | 'family' | 'fan' | null; pet_name?: string | null;
    label?: string; review_status?: string; matchable?: boolean;
}
export interface InterestNode { node_id: string; category_id: string; label: string; parent_id: string | null; kind: string; matchable: boolean }
export interface InterestTaxonomy { catalog_version: string; categories: { category_id: string; label: string }[]; nodes: InterestNode[] }
export interface InterestSearch { catalog_version: string; total: number; items: InterestNode[] }
export interface DraftForm extends Identity { reviewed_systems: ReviewedSystem[]; improvements: Improvement[]; credits: Credits; interests: Interest[] }
export type DraftPatch = Partial<DraftForm> & { expected_revision: number }
export interface OnboardingJob {
    job_id: string; property_id: string; document_id: string | null; kind: 'extraction' | 'processing' | 'rebuild';
    status: 'pending' | 'running' | 'completed' | 'failed' | 'retried'; progress: number; attempts: number;
    error: string | null; retryable: boolean;
    result: { identity?: Partial<Identity>; system_suggestions?: ReviewedSystem[]; original_filename?: string; process_id?: string; system_count?: number;
        summary?: { systems_updated: number; systems_added: number; systems_kept: number; systems_removed: number; messages_replaced: number; messages_planned: number } };
}
/** `is_new`: uploaded after the current timeline was built, so it can rebuild it. */
export interface DraftDocument { document_id: string; filename: string; doc_type: string; storage_status: string; is_new?: boolean }
export interface DraftReview {
    property_id: string; is_draft: boolean; revision: number; identity: Identity;
    reviewed_systems: ReviewedSystem[]; improvements: Improvement[]; credits: Credits; interests: Interest[];
    documents: DraftDocument[]; jobs: OnboardingJob[]; validation_errors: { field: string; message: string }[];
    warnings: string[]; legacy_wins_needing_review: string | null; process_id: string | null;
    interest_counts: Record<string, { saved: number; needs_review: number }>;
    saved_interest_count: number; needs_review_count: number; dated_improvement_count: number;
    system_preview: { system_key: string; system_type: string; name?: string; current_age: number | null; age_anchor_precision: string | null; age_source: string }[];
    /** Confirmed full replacements that match several units: the agent names the replaced one. */
    pending_replacements?: PendingReplacement[];
}
export interface PendingReplacement {
    improvement_id: string; category: string; installed_year: number | null; roof_type: string | null;
    choices: { system_id: string; system_type: string; name: string; brand: string | null; age_at_inspection: number | null }[];
}
export interface OnboardingUpload { success: boolean; property_id: string; document_id?: string; upload_id: string; job_id: string; status: string; reused?: boolean }
export interface OnboardingConfirmation { success: boolean; property_id: string; process_id: string; job_id?: string; status: string; revision?: number; replayed?: boolean; warning?: string }

export const SYSTEM_TYPES = ['hvac', 'roof_shingle', 'roof_tile', 'roof_metal', 'roof_flat', 'water_heater', 'water_heater_tankless', 'pool_equipment', 'electrical', 'plumbing', 'appliances']
export const IMPROVEMENT_CATEGORIES: Improvement['category'][] = ['roof', 'hvac', 'water_heater', 'electrical', 'plumbing', 'pool_equipment', 'appliances', 'windows', 'solar', 'other']
export const label = (value: string) => value.split('_').map(word => word === 'hvac' ? 'HVAC' : word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
const pick = <T extends object, K extends keyof T>(value: T, keys: readonly K[]): Pick<T, K> => Object.fromEntries(keys.filter(key => key in value).map(key => [key, value[key]])) as Pick<T, K>
const SYSTEM_KEYS = ['system_key', 'system_type', 'name', 'brand', 'age_at_inspection', 'source_document_id', 'mfg_year', 'inspection_condition', 'inspection_status', 'age_basis', 'extraction_details'] as const
const IMPROVEMENT_KEYS = ['improvement_id', 'category', 'work_type', 'scope', 'system_key', 'installed_year', 'roof_type', 'description', 'notes', 'estimated_value', 'currency', 'claimed_added_useful_life_years', 'source_document_id'] as const
/** Only the category was chosen: nothing would be lost by unselecting it. */
export const isBlankImprovement = (row: Improvement) => row.work_type === 'unknown'
    && IMPROVEMENT_KEYS.every(key => ['improvement_id', 'category', 'work_type', 'currency'].includes(key) || row[key] == null || row[key] === '')
const INTEREST_KEYS = ['category_id', 'node_id', 'custom_text', 'parent_id', 'affiliation', 'pet_name'] as const
const IDENTITY_KEYS = ['client_name', 'address', 'city', 'state', 'zip_code', 'inspection_date', 'last_sale_price', 'last_sale_date'] as const

export function formFromReview(review: DraftReview): DraftForm {
    return {
        ...review.identity,
        inspection_date: review.identity.inspection_date?.slice(0, 10) || null,
        last_sale_date: review.identity.last_sale_date?.slice(0, 10) || null,
        reviewed_systems: review.reviewed_systems, improvements: review.improvements,
        credits: review.credits, interests: review.interests,
    }
}

export function inputFields(form: DraftForm): DraftForm {
    const identity = Object.fromEntries(IDENTITY_KEYS.map(key => [key, form[key] === '' ? null : form[key]])) as unknown as Identity
    return {
        ...identity,
        reviewed_systems: form.reviewed_systems.map(row => pick(row, SYSTEM_KEYS)),
        improvements: form.improvements.map(row => pick(row, IMPROVEMENT_KEYS)),
        credits: { status: form.credits.status, types: form.credits.types },
        interests: form.interests.map(row => pick(row, INTEREST_KEYS)),
    }
}

/** Only changed fields are sent, especially sale facts whose provenance must stay intact. */
export function buildDraftPatch(form: DraftForm, baseline: DraftReview): DraftPatch {
    const values = inputFields(form), before = inputFields(formFromReview(baseline))
    return { expected_revision: baseline.revision, ...Object.fromEntries(Object.entries(values)
        .filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key as keyof DraftForm]))) }
}
export const hasDraftEdits = (form: DraftForm, baseline: DraftReview) => Object.keys(buildDraftPatch(form, baseline)).length > 1

/** The sections that stay editable once a property is confirmed. */
export type DetailsPatch = { expected_revision: number } & Partial<Pick<DraftForm, 'improvements' | 'credits' | 'interests'>>
export function buildDetailsPatch(form: DraftForm, baseline: DraftReview): DetailsPatch {
    return pick(buildDraftPatch(form, baseline), ['expected_revision', 'improvements', 'credits', 'interests']) as DetailsPatch
}
/** The build behind the current or upcoming timeline; a retried one is replaced by its retry. */
export const latestTimelineJob = (review: DraftReview) => review.jobs.filter(job => job.kind !== 'extraction' && job.status !== 'retried').at(-1)

/** Explicit conflict resolution: reapply only the agent's changed fields to the latest draft. */
export function rebaseDraft(form: DraftForm, baseline: DraftReview, latest: DraftReview): DraftForm {
    const { expected_revision: _revision, ...changes } = buildDraftPatch(form, baseline)
    void _revision
    return { ...formFromReview(latest), ...changes }
}
export function interestKey(value: Interest): string {
    return value.node_id || `${value.parent_id || value.category_id}:${value.custom_text?.trim().toLocaleLowerCase()}`
}
export function addInterest(values: Interest[], value: Interest): Interest[] {
    return values.some(item => interestKey(item) === interestKey(value)) ? values : [...values, value]
}
export function validateDraft(form: DraftForm, confirming = false): string[] {
    const errors: string[] = []
    if (confirming) for (const key of ['client_name', 'address', 'city', 'state', 'zip_code'] as const) {
        if (!form[key]?.trim()) errors.push(`${label(key)} is required to confirm.`)
    }
    if (form.zip_code && !/^\d{5}(-\d{4})?$/.test(form.zip_code)) errors.push('Use a five-digit ZIP code or ZIP+4.')
    const today = new Date(), day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    for (const key of ['inspection_date', 'last_sale_date'] as const) if (form[key] && form[key]! > day) errors.push(`${label(key)} cannot be in the future.`)
    const names = new Set<string>()
    if (form.last_sale_price != null && (!Number.isInteger(form.last_sale_price) || form.last_sale_price < 0)) errors.push('Last sale price must be a nonnegative whole number.')
    for (const system of form.reviewed_systems) {
        const name = `${system.system_type}:${system.name.toLowerCase().trim()}`
        if (names.has(name)) errors.push('Give systems of the same type distinct unit names.')
        names.add(name)
        if (system.age_at_inspection != null && (!Number.isFinite(system.age_at_inspection) || system.age_at_inspection < 0 || system.age_at_inspection > 300)) errors.push('Age at inspection must be between 0 and 300 years.')
        if (system.age_at_inspection != null && !form.inspection_date) errors.push('An age at inspection requires an inspection date.')
    }
    for (const improvement of form.improvements) {
        if (improvement.category === 'other' && !improvement.description?.trim()) errors.push('Describe each custom improvement.')
        if (improvement.work_type === 'replacement' && !improvement.scope) errors.push('Choose full or partial for each replacement.')
        if (improvement.installed_year != null && (!Number.isInteger(improvement.installed_year) || improvement.installed_year < 1800 || improvement.installed_year > today.getFullYear())) errors.push('Use a valid installation year, no later than this year.')
        if (improvement.estimated_value != null && (!Number.isFinite(Number(improvement.estimated_value)) || Number(improvement.estimated_value) < 0)) errors.push('Estimated value must be a nonnegative number.')
        if (improvement.claimed_added_useful_life_years != null && (!Number.isInteger(improvement.claimed_added_useful_life_years) || improvement.claimed_added_useful_life_years < 0 || improvement.claimed_added_useful_life_years > 100)) errors.push('Claimed added useful life must be a whole number between 0 and 100.')
        if (improvement.system_key && !form.reviewed_systems.some(system => system.system_key === improvement.system_key)) errors.push('Choose an existing system for each targeted improvement.')
    }
    return [...new Set(errors)]
}
export function validatePdf(file: { name: string; size: number }): string | null {
    if (!file.name.toLowerCase().endsWith('.pdf')) return 'Choose a PDF document.'
    if (file.size === 0 || file.size > 25 * 1024 * 1024) return 'Each PDF must be nonempty and no larger than 25 MB.'
    return null
}
export const jobIsActive = (job: Pick<OnboardingJob, 'status'>) => job.status === 'pending' || job.status === 'running'

export async function watchOnboardingJob(
    read: (signal: AbortSignal) => Promise<OnboardingJob>, update: (job: OnboardingJob) => void,
    signal: AbortSignal, wait = waitForPoll,
): Promise<'terminal' | 'paused' | 'cancelled'> {
    for (let count = 0; count < 120; count++) {
        if (signal.aborted) return 'cancelled'
        const job = await read(signal)
        if (signal.aborted) return 'cancelled'
        update(job)
        if (!jobIsActive(job)) return 'terminal'
        if (count < 119) await wait(5000, signal)
    }
    return 'paused'
}
function waitForPoll(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise(resolve => {
        if (signal.aborted) return resolve()
        const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve() }
        const timer = setTimeout(done, ms)
        signal.addEventListener('abort', done, { once: true })
    })
}
