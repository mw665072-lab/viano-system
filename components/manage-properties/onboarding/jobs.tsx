"use client"

import { useEffect, useRef, useState } from 'react'
import { onboardingAPI } from '@/lib/api'
import { jobIsActive, watchOnboardingJob, type OnboardingJob } from '@/lib/onboarding'
import { actionClass } from './fields'

export function JobStatus({ job, onSettled, onRetry, disabled }: { job: OnboardingJob; onSettled: () => void; onRetry: (id: string) => void; disabled: boolean }) {
    const [observed, setObserved] = useState<OnboardingJob | null>(null)
    const [problem, setProblem] = useState<string | null>(null)
    const [version, setVersion] = useState(0)
    const settled = useRef(onSettled)
    useEffect(() => { settled.current = onSettled }, [onSettled])
    const active = jobIsActive(job)
    useEffect(() => {
        if (!active) return
        const controller = new AbortController()
        watchOnboardingJob(signal => onboardingAPI.getJob(job.job_id, signal), value => {
            setObserved(value)
            setProblem(null)
        }, controller.signal).then(outcome => {
            if (controller.signal.aborted) return
            if (outcome === 'terminal') settled.current()
            if (outcome === 'paused') setProblem('Work continues in the background. Check again for an update.')
        }).catch(() => { if (!controller.signal.aborted) setProblem('Could not read progress. Your saved draft is safe.') })
        return () => controller.abort()
    }, [job.job_id, active, version])
    const current = active && observed?.job_id === job.job_id ? observed : job
    return <div className="rounded-lg border border-gray-200 dark:border-white/10 p-3 space-y-2">
        <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-medium break-all">{current.result.original_filename ?? (current.kind === 'rebuild' ? 'Building your new timeline' : current.kind === 'processing' ? 'Preparing property reminders' : 'Reading inspection report')}</span><span role="status">{current.status === 'retried' ? 'Replaced by a retry' : current.status}{jobIsActive(current) ? ` · ${current.progress ?? 0}%` : ''}</span></div>
        {jobIsActive(current) && <progress aria-label="Job progress" className="w-full h-2 accent-orange-500" value={current.progress ?? 0} max={100} />}
        {current.error && current.status === 'failed' && <p className="text-sm text-red-600">{current.error}</p>}
        {problem && <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">{problem} <button type="button" className="underline" onClick={() => setVersion(v => v + 1)}>Check progress</button></p>}
        {current.retryable && current.status === 'failed' && <button type="button" className={actionClass} disabled={disabled} onClick={() => onRetry(current.job_id)}>Retry {current.kind === 'rebuild' ? 'building' : current.kind === 'processing' ? 'processing' : 'extraction'}</button>}
    </div>
}
