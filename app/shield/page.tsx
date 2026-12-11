import type { Metadata } from "next"
import Link from "next/link"
import { pageMetadata } from "@/lib/page-meta"
import { ArrowRight, Shield } from "lucide-react"

export const metadata: Metadata = pageMetadata("/shield")

/** Shield is in beta: a placeholder in the app shell until the feature ships. */
export default function ShieldPage() {
  return (
    <div className="flex min-h-full items-center justify-center py-10">
      <section
        aria-labelledby="shield-heading"
        className="w-full max-w-xl rounded-[24px] border border-gray-100 dark:border-white/10 bg-white dark:bg-[#1a1a1a] p-6 sm:p-10 text-center"
        style={{ fontFamily: "Manrope, sans-serif" }}
      >
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-50 dark:bg-purple-500/15">
          <Shield className="h-7 w-7 text-purple-600 dark:text-purple-300" aria-hidden="true" />
        </div>
        <span className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold tracking-wide bg-purple-600 text-white">
          BETA
        </span>
        <h2 id="shield-heading" className="mt-3 text-2xl font-bold text-[#0C1D38] dark:text-white">
          Shield is coming soon
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-gray-600 dark:text-gray-300">
          We&apos;re still building Shield. It will show up here as soon as it&apos;s ready for your account.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#E8730A] px-5 text-sm font-semibold text-white hover:bg-[#d1670a] transition-colors"
          >
            Back to Dashboard
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/messages"
            className="inline-flex h-11 w-full sm:w-auto items-center justify-center rounded-xl border border-gray-200 dark:border-white/10 px-5 text-sm font-semibold text-[#0C1D38] dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
          >
            Go to Messages
          </Link>
        </div>
      </section>
    </div>
  )
}
