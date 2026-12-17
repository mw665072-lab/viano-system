import { ApiError, type OutreachVerification, type PermitCheckStatus } from '@/lib/api';

/**
 * One reading of an update's permit check for every view (Messages list, property queue, message
 * dialog), from the backend's `check_status` vocabulary.
 */

export const PERMIT_CHECK_STATUSES: readonly PermitCheckStatus[] = [
    'pending', 'scheduled', 'verified', 'not_applicable', 'unavailable', 'failed', 'awaiting_review',
];

export interface PermitCheckCopy {
    /** Short chip text. */
    label: string;
    /** What it means for the message (tooltip / screen-reader description). */
    description: string;
    tone: 'progress' | 'neutral' | 'success' | 'warning' | 'danger' | 'hold';
}

export const PERMIT_CHECK_COPY: Record<PermitCheckStatus, PermitCheckCopy> = {
    pending: {
        label: 'Checking permits',
        description: 'Permits are being checked for this home. The message is prepared when the check finishes.',
        tone: 'progress',
    },
    scheduled: {
        label: 'Permit check scheduled',
        description: 'Permits are checked at the start of the month this update is due.',
        tone: 'neutral',
    },
    verified: {
        label: 'Permits checked',
        description: 'Checked against permits: no recent replacement found.',
        tone: 'success',
    },
    not_applicable: {
        label: 'No permit check',
        description: 'No permit check applies to this update. It is based on the inspection.',
        tone: 'neutral',
    },
    unavailable: {
        label: 'Permit check unavailable',
        description: "The permit check couldn't be done right now. The update is based on the inspection and is checked again later.",
        tone: 'warning',
    },
    failed: {
        label: 'Permit check failed',
        description: "Permits can't be checked for this home. The update is based on the inspection.",
        tone: 'danger',
    },
    awaiting_review: {
        label: 'Awaiting review',
        description: "On hold until this home's System Update Check is answered.",
        tone: 'hold',
    },
};

export const isPermitCheckStatus = (value: unknown): value is PermitCheckStatus =>
    typeof value === 'string' && (PERMIT_CHECK_STATUSES as readonly string[]).includes(value);

/** Anything that carries a permit check: a list item, a card (with its draft), or a home summary. */
export interface PermitCheckSource {
    verification?: Pick<OutreachVerification, 'check_status'> | null;
    permit_check?: { status?: string | null } | string | null;
    draft?: { permit_check?: string | null } | null;
}

/**
 * The permit check status to show, or null when the update states no system age (or the backend
 * sent none). The live status (`verification.check_status`) wins; a card's draft status is the
 * fallback, since it is the status the draft was prepared with.
 */
export function permitCheckStatus(source: PermitCheckSource | null | undefined): PermitCheckStatus | null {
    if (!source) return null;
    const home = typeof source.permit_check === 'string' ? source.permit_check : source.permit_check?.status;
    for (const value of [source.verification?.check_status, home, source.draft?.permit_check]) {
        if (isPermitCheckStatus(value)) return value;
    }
    return null;
}

/** Used when a 409 verification_pending carries no wait (neither body nor header). */
export const DEFAULT_PERMIT_RETRY_SECONDS = 5;
const MAX_PERMIT_RETRY_SECONDS = 300;

/**
 * How long to wait before asking again after a 409 verification_pending: what the server asked
 * for (retry_after_seconds / Retry-After), rounded up, at least 1 s and at most 5 minutes.
 */
export function permitRetrySeconds(err: unknown): number {
    const seconds = err instanceof ApiError ? err.retryAfterSeconds : null;
    if (seconds == null || !Number.isFinite(seconds)) return DEFAULT_PERMIT_RETRY_SECONDS;
    return Math.min(MAX_PERMIT_RETRY_SECONDS, Math.max(1, Math.ceil(seconds)));
}
