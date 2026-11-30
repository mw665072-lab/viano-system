import type { FeatureCapability, VerificationRequest } from './api';

export function capabilityAction(capability: Partial<FeatureCapability> | null | undefined) {
    return capability?.billing_action === 'upgrade' ? 'upgrade' : 'update_payment';
}

/** Null means stop polling; durable retries continue on the server. */
export function verificationPollDelay(request: VerificationRequest, polls: number, now = Date.now()): number | null {
    if (!['pending', 'running'].includes(request.state) || !request.request_id || polls >= 120) return null;
    const retry = request.next_retry_at ? Date.parse(request.next_retry_at) - now : 0;
    if (retry > 60_000) return null;
    return Math.max(3000, Number.isFinite(retry) ? retry : 0);
}

export function verificationMessage(request: VerificationRequest | null, reason?: string | null): string {
    const code = reason ?? request?.reason;
    if (request?.state === 'completed') return request.cache_reused
        ? 'Checked using saved permit evidence.' : 'Permit check completed.';
    if (request?.state === 'running') return 'Checking permit evidence. You can keep working.';
    if (request?.state === 'pending') return 'Check queued. Scheduled retries continue in the background.';
    if (request?.state === 'failed') return 'The permit check could not finish. Your inspection information is still available.';
    if (request?.state === 'unknown' || code === 'outcome_unknown') return 'The check needs review before another lookup can run.';
    const messages: Record<string, string> = {
        feature_off: 'Permit checks are not enabled yet.',
        not_allowlisted: 'Permit checks are not available for this account yet.',
        too_new: 'This inspection is too recent for a permit check.',
        no_inspection_date: 'Add an inspection date before checking permit evidence.',
        processing_incomplete: 'Permit checks become available after property processing finishes.',
        property_not_live: 'Permit checks are available for active properties.',
        no_reviewable_systems: 'Add property systems before checking permit evidence.',
        budget_exhausted: 'Permit checks are temporarily unavailable.',
        retry_not_due: 'A retry is scheduled. No new lookup is needed.',
        address_mismatch: 'The property address needs review before permit evidence can be used.',
        free_tier: 'Your inspection information and manual system controls remain available.',
    };
    return (code && messages[code]) || 'No new permit lookup is available right now. Your inspection information is unchanged.';
}

/** One POST is supplied by the caller; polling only uses GET and stops on cancellation. */
export async function watchVerification(
    initial: Promise<VerificationRequest>,
    read: (id: string) => Promise<VerificationRequest>,
    update: (request: VerificationRequest) => void,
    signal: AbortSignal,
    wait: (ms: number, signal: AbortSignal) => Promise<void> = abortableWait,
) {
    let request = await initial;
    let polls = 0;
    while (!signal.aborted) {
        update(request);
        const delay = verificationPollDelay(request, polls++);
        if (delay === null) return;
        await wait(delay, signal);
        if (signal.aborted) return;
        request = await read(request.request_id!);
    }
}

function abortableWait(ms: number, signal: AbortSignal) {
    return new Promise<void>((resolve) => {
        if (signal.aborted) return resolve();
        const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve(); };
        const timer = setTimeout(finish, ms);
        signal.addEventListener('abort', finish, { once: true });
    });
}
