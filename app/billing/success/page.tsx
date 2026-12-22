"use client";

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { CheckCircle, ArrowRight, Clock, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { billingAPI, type BillingStatusResponse } from '@/lib/api';
import { DASHBOARD_KEYS } from '@/lib/dashboard-data';
import { fetchShared } from '@/lib/shared-request';

/** Stripe appends {CHECKOUT_SESSION_ID} to the success URL; anything else is not a checkout return. */
const CHECKOUT_SESSION = /^cs_(test|live)_[A-Za-z0-9]+$/;
const PAID_STATUSES = new Set(['active', 'trialing']);
const CHECK_INTERVAL_MS = 2000;
const MAX_CHECKS = 10;

/** Paid only once the webhook has recorded an active individual subscription. */
const isPaid = (status: BillingStatusResponse) =>
    status.has_subscription && status.funding_source !== 'brokerage'
    && PAID_STATUSES.has(status.subscription?.status ?? status.status ?? '');

type Confirmation = 'checking' | 'confirmed' | 'unconfirmed' | 'not_checkout';

const BillingSuccessContent = () => {
    const searchParams = useSearchParams();
    const router = useRouter();
    const sessionId = searchParams.get('session_id');
    const isCheckoutReturn = Boolean(sessionId && CHECKOUT_SESSION.test(sessionId));
    const [countdown, setCountdown] = useState(5);
    const [status, setStatus] = useState<BillingStatusResponse | null>(null);
    const [confirmation, setConfirmation] = useState<Confirmation>(isCheckoutReturn ? 'checking' : 'not_checkout');
    const [attempt, setAttempt] = useState(0);

    // The Stripe webhook can land a few seconds after the redirect, so poll the billing status
    // (refreshing the shared copy the dashboard reads) before saying anything about the payment.
    useEffect(() => {
        if (!isCheckoutReturn) return;
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const check = async (count: number) => {
            try {
                const next = await fetchShared(DASHBOARD_KEYS.billing, billingAPI.getStatus, 0);
                if (cancelled) return;
                setStatus(next);
                if (isPaid(next)) return setConfirmation('confirmed');
            } catch {
                if (cancelled) return;
            }
            if (count + 1 >= MAX_CHECKS) return setConfirmation('unconfirmed');
            timer = setTimeout(() => void check(count + 1), CHECK_INTERVAL_MS);
        };
        void check(0);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [isCheckoutReturn, attempt]);

    useEffect(() => {
        if (confirmation !== 'confirmed') return;
        if (countdown > 0) {
            const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
            return () => clearTimeout(timer);
        } else {
            router.push('/dashboard');
        }
    }, [confirmation, countdown, router]);

    if (confirmation !== 'confirmed') return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-start md:items-center justify-center p-4 pb-[calc(106px+env(safe-area-inset-bottom,0px))] md:pb-4">
            <Card className="max-w-[500px] w-full bg-white border-0 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.1)] rounded-[40px] p-8 md:p-12 text-center">
                <div className="w-24 h-24 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-8">
                    {confirmation === 'checking'
                        ? <Loader2 className="w-12 h-12 text-gray-500 animate-spin" aria-hidden="true" />
                        : <Clock className="w-12 h-12 text-gray-500" aria-hidden="true" />}
                </div>
                <div role="status" aria-live="polite">
                    <h1 className="text-3xl font-bold text-gray-900 mb-4 tracking-tight">
                        {confirmation === 'checking' ? 'Confirming your payment…'
                            : confirmation === 'unconfirmed' ? 'We couldn’t confirm your payment yet' : 'No payment to confirm'}
                    </h1>
                    <p className="text-gray-600 mb-8 leading-relaxed">
                        {confirmation === 'checking' ? 'This usually takes a few seconds.'
                            : confirmation === 'unconfirmed'
                                ? 'Your plan isn’t active yet. If you completed checkout, it can take a minute to update. Check again, or review your plan on the billing page.'
                                : 'This page only confirms a checkout you just completed. Your current plan is on the billing page.'}
                    </p>
                </div>
                {confirmation !== 'checking' && <div className="space-y-3">
                    {confirmation === 'unconfirmed' && <Button
                        onClick={() => { setConfirmation('checking'); setAttempt(value => value + 1); }}
                        className="w-full h-14 bg-primary hover:bg-primary/90 text-white rounded-2xl font-semibold"
                    >
                        Check again
                    </Button>}
                    <Button
                        onClick={() => router.push('/billing')}
                        className="w-full h-14 bg-white border-2 border-gray-100 hover:bg-gray-50 text-gray-900 rounded-2xl font-semibold"
                    >
                        Go to billing
                    </Button>
                </div>}
            </Card>
        </div>
    );

    return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-50 rounded-full blur-[120px] opacity-60" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-50 rounded-full blur-[120px] opacity-60" />
            </div>

            <Card className="max-w-[500px] w-full bg-white/80 backdrop-blur-xl border-0 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.1)] rounded-[40px] p-8 md:p-12 text-center relative z-10 overflow-hidden">
                {/* Success Animation Background */}
                <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-green-400 via-emerald-500 to-teal-400" />
                
                {/* Icon Container */}
                <div className="relative mb-8">
                    <div className="w-24 h-24 bg-green-50 rounded-full flex items-center justify-center mx-auto animate-bounce-subtle">
                        <CheckCircle className="w-12 h-12 text-green-500" />
                    </div>
                    {/* Decorative Elements */}
                    <div className="absolute top-0 right-[30%] animate-pulse">
                        <Sparkles className="w-5 h-5 text-amber-400 opacity-50" />
                    </div>
                    <div className="absolute bottom-4 left-[30%] animate-pulse delay-700">
                        <Sparkles className="w-4 h-4 text-blue-400 opacity-50" />
                    </div>
                </div>

                <h1 className="text-3xl font-bold text-gray-900 mb-4 tracking-tight">
                    Payment Successful!
                </h1>
                
                <p className="text-gray-600 mb-8 leading-relaxed">
                    {status && <>Your account is now on the <span className="font-bold text-gray-900">{status.plan_name}</span> &mdash; you can manage up to {status.property_limit} properties.</>}
                </p>

                <div className="space-y-4">
                    <Button 
                        onClick={() => router.push('/dashboard')}
                        className="w-full h-14 bg-primary hover:bg-primary/90 text-white rounded-2xl font-semibold shadow-lg transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                    >
                        Go to Dashboard
                        <ArrowRight className="w-5 h-5" />
                    </Button>
                    
                    <div className="pt-4 flex items-center justify-center gap-2 text-sm text-gray-400">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Redirecting in {countdown} seconds...</span>
                    </div>
                </div>

                {/* Session Info (Subtle) */}
                {sessionId && (
                    <p className="mt-8 text-[10px] text-gray-300 font-mono break-all opacity-50">
                        Session: {sessionId}
                    </p>
                )}
            </Card>

            <style jsx global>{`
                @keyframes bounce-subtle {
                    0%, 100% { transform: translateY(0); }
                    50% { transform: translateY(-8px); }
                }
                .animate-bounce-subtle {
                    animation: bounce-subtle 3s ease-in-out infinite;
                }
            `}</style>
        </div>
    );
};

const BillingSuccessPage = () => {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
                <Card className="max-w-[500px] w-full bg-white/80 backdrop-blur-xl border-0 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.1)] rounded-[40px] p-8 md:p-12 flex flex-col items-center gap-6">
                    <Skeleton className="w-24 h-24 rounded-full" />
                    <Skeleton className="h-8 w-64" />
                    <div className="w-full space-y-2 flex flex-col items-center">
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-4/5" />
                    </div>
                    <Skeleton className="h-14 w-full rounded-2xl mt-2" />
                </Card>
            </div>
        }>
            <BillingSuccessContent />
        </Suspense>
    );
};

export default BillingSuccessPage;
