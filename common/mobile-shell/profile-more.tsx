"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ReactNode } from "react"
import { ChevronRight, Lock, LogOut, Moon, Shield, Sparkles, Sun } from "lucide-react"
import { clearAuth } from "@/lib/api"
import { useTheme } from "@/common/theme/theme-provider"
import { usePlanUpgrade } from "@/components/billing/use-plan-upgrade"

const ROW =
  "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left hover:bg-control-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"

function RowIcon({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" }) {
  return (
    <span aria-hidden="true" className={`flex h-9 w-9 flex-none items-center justify-center rounded-[10px] ${tone === "brand" ? "bg-primary text-white" : "bg-chip-gray text-chip-gray-ink"}`}>
      {children}
    </span>
  )
}

/**
 * Phones only (the sidebar is hidden there): what the sidebar offers that the tab bar doesn't —
 * Upgrade Plan, Shield, Contractors — plus the theme and signing out.
 */
export function ProfileMoreMobile() {
  const router = useRouter()
  const { theme, toggleTheme } = useTheme()
  const upgrade = usePlanUpgrade()
  const dark = theme === "dark"

  return (
    <section aria-labelledby="profile-more-title" className="mt-6 overflow-hidden rounded-[20px] border border-surface-border bg-surface font-manrope text-ink md:hidden">
      <h2 id="profile-more-title" className="px-4 pb-1 pt-4 text-[12px] font-bold uppercase tracking-[0.08em] text-ink-muted">More</h2>
      <ul className="divide-y divide-surface-border">
        {!upgrade.isTopPlan && (
          <li>
            <button type="button" onClick={upgrade.upgrade} className={ROW}>
              <RowIcon tone="brand"><Sparkles className="h-[18px] w-[18px]" /></RowIcon>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold">{upgrade.label}</span>
                {upgrade.planName && <span className="block truncate text-[13px] text-ink-muted">Current plan: {upgrade.planName}</span>}
              </span>
              <ChevronRight className="h-5 w-5 flex-none text-ink-muted" aria-hidden="true" />
            </button>
          </li>
        )}
        <li>
          <Link href="/shield" className={ROW}>
            <RowIcon><Shield className="h-[18px] w-[18px]" /></RowIcon>
            <span className="min-w-0 flex-1 text-[15px] font-bold">Shield</span>
            <span className="rounded bg-purple-600 px-1.5 py-0.5 text-[10px] font-bold text-white">BETA</span>
            <ChevronRight className="h-5 w-5 flex-none text-ink-muted" aria-hidden="true" />
          </Link>
        </li>
        <li>
          {/* Locked like the sidebar's item: there's no Contractors page yet, so it offers the upgrade. */}
          <button type="button" onClick={upgrade.upgrade} className={ROW} aria-describedby="contractors-note">
            <RowIcon><Lock className="h-[18px] w-[18px]" /></RowIcon>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold">Contractors</span>
              <span id="contractors-note" className="block text-[13px] text-ink-muted">Available on Pro — upgrade to unlock</span>
            </span>
            <span className="text-[10px] font-bold text-ink-muted">PRO</span>
          </button>
        </li>
        <li>
          <button type="button" role="switch" aria-checked={dark} onClick={toggleTheme} className={ROW}>
            <RowIcon>{dark ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}</RowIcon>
            <span className="min-w-0 flex-1 text-[15px] font-bold">Dark mode</span>
            <span aria-hidden="true" className={`relative inline-flex h-6 w-11 flex-none items-center rounded-full transition-colors ${dark ? "bg-success" : "bg-track"}`}>
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${dark ? "translate-x-6" : "translate-x-1"}`} />
            </span>
          </button>
        </li>
        <li>
          <button type="button" onClick={() => { clearAuth(); router.push("/login") }} className={`${ROW} text-danger-ink`}>
            <RowIcon><LogOut className="h-[18px] w-[18px]" /></RowIcon>
            <span className="min-w-0 flex-1 text-[15px] font-bold">Log out</span>
          </button>
        </li>
      </ul>
      {upgrade.modal}
    </section>
  )
}
