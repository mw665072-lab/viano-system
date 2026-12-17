// lib/property-quota.ts - Plan-limit and upload-slot helpers
import { capabilityAction } from '@/lib/verification-flow';
//
// Two numbers to keep apart:
// - `remaining`: properties the user can still CONFIRM (plan limit − active). Drafts don't count.
// - upload slots: `remaining − pending_drafts`. Drafts DO block new uploads, so a user can never
//   hold more unconfirmed drafts than they could confirm.
//
// Every reader falls back to the pre-quota-hardening fields so the UI works against either
// backend version.

import {
    ApiError,
    BillingError,
    billingAPI,
    type BillingLock,
    type BillingStatusResponse,
    type BulkUploadQuotaResponse,
    type QuotaLimitDetail,
} from '@/lib/api';

/** Properties counted against the plan ("X of Y used"). Drafts and transferred rows are excluded. */
export const usedProperties = (b: BillingStatusResponse): number =>
    b.active_properties ?? b.total_properties;

/** How many files the user can upload right now. */
export const uploadSlots = (q: BulkUploadQuotaResponse): number =>
    q.upload_slots ?? q.remaining;

/** Unconfirmed drafts the user already has. */
export const pendingDrafts = (q: BulkUploadQuotaResponse): number =>
    q.pending_drafts ?? 0;

/** True when unconfirmed drafts (not the plan limit) are what's blocking new uploads. */
export const draftsBlockUploads = (q: BulkUploadQuotaResponse): boolean =>
    uploadSlots(q) === 0 && q.remaining > 0;

/** Where the drafts banner sends the user. */
export const DRAFTS_LIST_HREF = '/manage-properties?status=Draft';

/** Copy for the drafts banner. */
export function draftsBlockingMessage(drafts: number): string {
    if (drafts <= 0) return 'Confirm or delete your unconfirmed properties to upload more.';
    return `You have ${drafts} unconfirmed ${drafts === 1 ? 'property' : 'properties'}. Confirm or delete ${drafts === 1 ? 'it' : 'them'} to upload more.`;
}

/** Which button a limit case should show. */
export type LimitAction = 'subscribe' | 'upgrade' | 'update_payment' | 'review_drafts';

const PLAN_LIMIT_MESSAGES: Record<LimitAction, string> = {
    subscribe: "You've used all your free properties. Subscribe to add more.",
    upgrade: "You've reached your plan's property limit. Upgrade to add more.",
    update_payment: 'Your last payment failed. Update your payment method to add more properties.',
    review_drafts: draftsBlockingMessage(0),
};

/** Default copy for a limit case when there's no backend message to show. */
export const planLimitMessage = (action: LimitAction): string => PLAN_LIMIT_MESSAGES[action];

export interface UploadBlocker {
    action: LimitAction;
    message: string;
}

/**
 * Why uploads are blocked right now, or null when the user has upload slots.
 * `planAction` is the resolved button for `remaining === 0` (see resolvePlanLimitAction).
 */
export function getUploadBlocker(q: BulkUploadQuotaResponse, planAction: LimitAction | null): UploadBlocker | null {
    if (q.billing_lock) return billingLockBlocker(q.billing_lock);
    if (uploadSlots(q) > 0) return null;
    if (q.remaining > 0) {
        return { action: 'review_drafts', message: draftsBlockingMessage(pendingDrafts(q)) };
    }
    const action = planAction ?? 'upgrade';
    return { action, message: planLimitMessage(action) };
}

/**
 * Why a quota's `billing_lock` stops new properties (every "Add property" entry point), and the
 * billing button that fixes it. `code` is the entitlement reason: payment_required (a failed
 * payment) or billing_state_unknown (billing needs review).
 */
export function billingLockBlocker(lock: BillingLock): UploadBlocker {
    const action = capabilityAction(lock);
    if (action !== 'update_payment') return { action, message: planLimitMessage(action) };
    return {
        action,
        message: lock.code === 'payment_required'
            ? 'Your last payment failed. Update your payment method to add properties.'
            : 'Review your billing details before adding properties.',
    };
}

/** Payload for a 402 from any endpoint (BillingError from uploads, ApiError from confirm/create). */
export function getPlanLimitError(err: unknown): { message: string; requiresSubscription: boolean } | null {
    if (err instanceof BillingError) {
        return { message: err.message, requiresSubscription: err.requiresSubscription };
    }
    if (err instanceof ApiError && err.status === 402) {
        const detail = err.detail as Partial<QuotaLimitDetail> | null;
        return {
            message: err.message,
            requiresSubscription: !!(detail && typeof detail === 'object' && detail.requires_subscription),
        };
    }
    return null;
}

/** Pick the button for a billing status when the plan limit (not drafts) is the blocker. */
export function limitActionFromStatus(status: BillingStatusResponse | null): LimitAction {
    const capability = status?.capabilities?.permit_verification;
    if (capability && !capability.allowed) return capabilityAction(capability);
    if (status?.subscription?.status === 'past_due') return 'update_payment';
    if (status && !status.has_subscription) return 'subscribe';
    return 'upgrade';
}

/**
 * Resolve the button for a 402. `requires_subscription: true` → Subscribe. Otherwise it's either a
 * subscriber at their plan limit or a failed payment; billing status tells those apart.
 * Pass `undefined` when there's no 402 to read (e.g. the quota already shows `remaining: 0`).
 */
export async function resolvePlanLimitAction(requiresSubscription?: boolean): Promise<LimitAction> {

    let status: BillingStatusResponse | null = null;
    try {
        status = await billingAPI.getStatus();
    } catch {
        // Fall through to the safest generic choice below.
    }
    const capability = status?.capabilities?.permit_verification;
    if (capability && !capability.allowed) return capabilityAction(capability);
    if (status?.subscription?.status === 'past_due') return 'update_payment';
    if (!status) return 'update_payment';
    if (requiresSubscription === true) return 'subscribe';
    if (requiresSubscription === undefined) return limitActionFromStatus(status);
    return 'upgrade';
}

// ---- Messages paused for billing (GET /api/billing/status) ----

export interface MessagesPausedNotice {
    count: number;
    title: string;
    message: string;
    /** The billing button: update payment / manage billing → Stripe portal; subscribe → plans. */
    action: LimitAction;
    buttonLabel: string;
}

/**
 * The "messages paused" banner for a billing status, or null when nothing is paused
 * (`paused_count` 0). Worded from `paused_reason`. An older backend without paused_count falls
 * back to suspended_message_count.
 */
export function messagesPausedNotice(status: BillingStatusResponse | null | undefined): MessagesPausedNotice | null {
    if (!status) return null;
    const count = status.paused_count ?? status.suspended_message_count ?? 0;
    if (!(count > 0)) return null;
    const messages = `${count} scheduled ${count === 1 ? 'message is' : 'messages are'}`;
    switch (status.paused_reason) {
        case 'payment_failed':
            return {
                count, action: 'update_payment', buttonLabel: 'Update payment method',
                title: 'Messages paused: payment failed',
                message: `${messages} paused because your last payment failed. They resume once your payment method is updated.`,
            };
        case 'subscription_canceled':
            return {
                count, action: 'subscribe', buttonLabel: 'View plans',
                title: 'Messages paused: subscription ended',
                message: `${messages} paused because your subscription ended. Subscribe again to resume them.`,
            };
        case 'cancel_scheduled':
            return {
                count, action: 'update_payment', buttonLabel: 'Manage billing',
                title: 'Messages paused after your plan ends',
                message: `${messages} paused because they fall after your plan's cancellation date. Keep your plan to send them.`,
            };
        default:
            return {
                count, action: 'update_payment', buttonLabel: 'Manage billing',
                title: 'Messages paused',
                message: `${messages} paused because of your billing status. They resume once billing is resolved.`,
            };
    }
}
