"use client"

import Image from "next/image"
import Link from "next/link"
import { useCallback, useState, type ReactNode } from "react"
import { Building2, Home, MessageSquare, Plus, Search, User, type LucideIcon } from "lucide-react"
import { useUserName, type UserNameView } from "@/common/header"
import { ThemeToggle } from "@/common/theme/theme-toggle"
import { useOutreachMonth } from "@/lib/dashboard-data"
import { headerTitle, type PageMeta } from "@/lib/page-meta"
import { ClientSearch } from "./client-search"
import { useMobileChromeHidden } from "./chrome"

/**
 * The phone shell (below 768px), shared by every signed-in page: a top bar and a bottom tab bar
 * that stay put while only the page between them scrolls. They are flex rows of the full-height
 * shell, not overlays, so page content can never sit underneath the tab bar.
 */

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"

interface MobileTopBarProps { meta: PageMeta; hideHeading?: boolean }

export function MobileTopBar(props: MobileTopBarProps) {
  const user = useUserName()
  const [searchOpen, setSearchOpen] = useState(false)
  const closeSearch = useCallback(() => setSearchOpen(false), [])
  return <MobileTopBarView {...props} user={user} onSearch={() => setSearchOpen(true)}><ClientSearch open={searchOpen} onClose={closeSearch} /></MobileTopBarView>
}

/** The bar itself; it reads nothing, so it can also show while access is still being checked. */
export function MobileTopBarView({ meta, hideHeading = false, user, onSearch, children }: MobileTopBarProps & { user: UserNameView; onSearch?: () => void; children?: ReactNode }) {
  const { firstName, fullName, initials } = user
  const breadcrumb = meta.breadcrumb ?? []
  const parent = breadcrumb[breadcrumb.length - 1]
  const hidden = useMobileChromeHidden()

  if (hidden) return null

  return (
    <div className="flex-none border-b border-header-border bg-surface font-manrope md:hidden">
      {/* The page's title, for screen readers: the bar shows the brand instead. */}
      {!hideHeading && <h1 className="sr-only">{headerTitle(meta, firstName)}</h1>}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <Link href="/dashboard" aria-label="Viano home" className={`flex min-h-11 items-center gap-2 rounded-lg ${FOCUS}`}>
          <Image src="/logo-mark.svg" alt="" width={30} height={30} priority className="h-[30px] w-[30px] object-contain" />
          <span aria-hidden="true" className="text-[22px] font-bold leading-none tracking-[-0.01em] text-ink">viano</span>
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <button
            type="button"
            onClick={onSearch}
            disabled={!onSearch}
            aria-label="Search clients"
            aria-haspopup="dialog"
            className={`flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-control-hover ${FOCUS}`}
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link
            href="/profile"
            aria-label={fullName ? `${fullName} – View profile` : "View profile"}
            className={`flex h-11 w-11 items-center justify-center rounded-full ${FOCUS}`}
          >
            <span aria-hidden="true" className="flex h-[34px] w-[34px] items-center justify-center rounded-full border border-header-border bg-header-avatar text-[13px] font-bold text-ink">
              {initials}
            </span>
          </Link>
        </div>
      </div>
      {parent && (
        <div className="-mt-1 px-4 pb-2">
          <Link href={parent.href} className={`inline-flex min-h-8 items-center gap-1 rounded-sm text-[13px] text-ink-muted hover:underline underline-offset-2 ${FOCUS}`}>
            <span aria-hidden="true" className="text-base leading-none">‹</span>
            Back to {parent.label}
          </Link>
        </div>
      )}
      {children}
    </div>
  )
}

interface Tab {
  id: string
  label: string
  href: string
  icon: LucideIcon
}

const TABS: Tab[] = [
  { id: "home", label: "Home", href: "/dashboard", icon: Home },
  { id: "messages", label: "Messages", href: "/messages", icon: MessageSquare },
  { id: "add", label: "Add", href: "/manage-properties/add-properties", icon: Plus },
  { id: "properties", label: "Properties", href: "/manage-properties", icon: Building2 },
  { id: "profile", label: "Profile", href: "/profile", icon: User },
]

/** Which tab a page belongs to (the dashboard's "View all" pages are Home). */
export function activeTab(pathname: string): string | null {
  if (pathname === "/dashboard" || ["/requiring-action", "/top-appreciating-properties", "/recent-alerts", "/upcoming-touchpoints"].some(p => pathname.startsWith(p))) return "home"
  if (pathname.startsWith("/messages")) return "messages"
  if (pathname.startsWith("/manage-properties/add-properties")) return "add"
  if (pathname.startsWith("/manage-properties") || pathname.startsWith("/properties")) return "properties"
  if (pathname === "/shield" || pathname.startsWith("/profile") || pathname.startsWith("/billing")) return "profile"
  return null
}

export function MobileTabBar({ pathname }: { pathname: string }) {
  // Unsent messages: this month's pending updates, overdue carry-over included (the queue's own count).
  const { data: month } = useOutreachMonth()
  return <MobileTabBarView pathname={pathname} unsent={month?.pending_update_count ?? 0} />
}

export function MobileTabBarView({ pathname, unsent = 0 }: { pathname: string; unsent?: number }) {
  const active = activeTab(pathname)
  const hidden = useMobileChromeHidden()

  if (hidden) return null

  return (
    <nav
      aria-label="Main"
      className="flex-none border-t border-header-border bg-surface font-manrope md:hidden"
      style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))", minHeight: 0 }}
    >
      <ul className="grid grid-cols-5">
        {TABS.map(tab => {
          const Icon = tab.icon
          const isActive = active === tab.id
          const isAdd = tab.id === "add"
          const badge = tab.id === "messages" && unsent > 0 ? unsent : 0
          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                aria-label={badge ? `${tab.label}, ${badge} unsent` : undefined}
                className={`flex h-14 flex-col items-center justify-center gap-1 text-[11px] font-bold leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                  isActive ? "text-primary-strong" : "text-ink-muted"
                }`}
              >
                {isAdd ? (
                  <span aria-hidden="true" className="flex h-8 w-11 items-center justify-center rounded-[12px] bg-primary text-white">
                    <Plus className="h-5 w-5" strokeWidth={2.5} />
                  </span>
                ) : (
                  <span aria-hidden="true" className="relative">
                    <Icon className="h-6 w-6" strokeWidth={isActive ? 2.4 : 2} />
                    {badge > 0 && (
                      <span className="absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-extrabold leading-none text-white ring-2 ring-surface">
                        {badge > 99 ? "99+" : badge}
                      </span>
                    )}
                  </span>
                )}
                <span>{tab.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
