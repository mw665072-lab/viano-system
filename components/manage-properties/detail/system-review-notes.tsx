import { AlertTriangle, Info } from "lucide-react"
import { formatRemainingLife, type SystemStatusInput } from "@/lib/system-status"

const TONE = {
    high: "text-red-700 dark:text-red-400",
    medium: "text-amber-700 dark:text-amber-400",
    low: "text-gray-500 dark:text-gray-400",
} as const

/**
 * Under a system row: the inspector's dated remaining-life estimate next to
 * the lifespan rule's, which of them drives the alerts (with the Tier 1 /
 * Tier 2 dates), and the review flags the API raised. Renders nothing when
 * there is neither an estimate nor a flag.
 */
export function SystemReviewNotes({ system }: { system: SystemStatusInput }) {
    const remaining = formatRemainingLife(system)
    const flags = system.review_flags ?? []
    if (!remaining && !flags.length) return null
    return (
        <div className="mt-3 sm:ml-16 rounded-lg bg-[#F9F8F7] dark:bg-white/5 border border-gray-100 dark:border-white/10 px-3 py-2 space-y-1">
            {remaining && (
                <p className="text-xs text-gray-600 dark:text-gray-300">
                    {remaining.inspector}
                    {remaining.lifecycle && <span className="text-gray-400"> · </span>}
                    {remaining.lifecycle}
                </p>
            )}
            {remaining?.schedule && (
                <p className="text-xs text-gray-500 dark:text-gray-400">{remaining.schedule}</p>
            )}
            {flags.map(flag => (
                <p key={flag.code} className={`flex items-start gap-1.5 text-xs ${TONE[flag.severity] ?? TONE.low}`}>
                    {flag.severity === "low"
                        ? <Info className="w-3.5 h-3.5 mt-px flex-shrink-0" aria-hidden />
                        : <AlertTriangle className="w-3.5 h-3.5 mt-px flex-shrink-0" aria-hidden />}
                    <span>{flag.message}</span>
                </p>
            ))}
        </div>
    )
}
