import type { Metadata } from "next"
import Link from "next/link"
import { notFoundMetadata } from "@/lib/page-meta"
import { ArrowRight, SearchX } from "lucide-react"

export const metadata: Metadata = notFoundMetadata

/** Unknown URLs: shown inside the app shell (sidebar and header) instead of Next's default 404. */
export default function NotFound() {
  return (
    <div className="flex min-h-full items-center justify-center py-10">
      <section
        aria-labelledby="not-found-heading"
        className="w-full max-w-xl rounded-[24px] border border-gray-100 dark:border-white/10 bg-white dark:bg-[#1a1a1a] p-6 sm:p-10 text-center"
        style={{ fontFamily: "Manrope, sans-serif" }}
      >
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 dark:bg-white/10">
          <SearchX className="h-7 w-7 text-gray-500 dark:text-gray-300" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-[#E8730A]">404</p>
        <h2 id="not-found-heading" className="mt-1 text-2xl font-bold text-[#0C1D38] dark:text-white">
          We couldn&apos;t find that page
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-gray-600 dark:text-gray-300">
          The link may be out of date, or the page may have moved. Check the address, or pick up where you left off.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#E8730A] px-5 text-sm font-semibold text-white hover:bg-[#d1670a] transition-colors"
          >
            Go to Dashboard
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/manage-properties"
            className="inline-flex h-11 w-full sm:w-auto items-center justify-center rounded-xl border border-gray-200 dark:border-white/10 px-5 text-sm font-semibold text-[#0C1D38] dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
          >
            Manage Properties
          </Link>
        </div>
      </section>
    </div>
  )
}
