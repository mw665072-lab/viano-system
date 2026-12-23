"use client"

import { useState, useSyncExternalStore, type ComponentType } from "react"
import Image from "next/image"
import Link from "next/link"
import { Lock, Menu, Plus } from "lucide-react"
import { getStoredUserInfo } from "@/lib/api"
import { useCurrentUser } from "@/lib/current-user"
import { useUploadQuotaData } from "@/lib/dashboard-data"
import { billingLockBlocker } from "@/lib/property-quota"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { headerTitle, type PageMeta } from "@/lib/page-meta"
import { ThemeToggle } from "@/common/theme/theme-toggle"

const ADD_PROPERTY_HREF = "/manage-properties/add-properties"
const ADD_PROPERTY_LABEL = "Add New Property"
const BILLING_HREF = "/profile#billing"

interface AddPropertyProps { className: string; label: string }

function AddPropertyLink({ className, label }: AddPropertyProps) {
    return (
        <Link href={ADD_PROPERTY_HREF} aria-label={ADD_PROPERTY_LABEL} className={className}>
            <Plus className="h-5 w-5 min-[1152px]:h-4 min-[1152px]:w-4" aria-hidden="true" />
            <span className={label}>{ADD_PROPERTY_LABEL}</span>
        </Link>
    )
}

/**
 * "Add New Property": a link, or, while the quota carries a billing_lock, a disabled control that
 * opens the reason and a link to billing. The quota is the shared dashboard read (one request).
 */
function AddPropertyControl({ className, label }: AddPropertyProps) {
    const { data: quota } = useUploadQuotaData()
    const lock = quota?.billing_lock ? billingLockBlocker(quota.billing_lock) : null
    if (!lock) return <AddPropertyLink className={className} label={label} />
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-disabled="true"
                    aria-label={`${ADD_PROPERTY_LABEL} (unavailable)`}
                    title={lock.message}
                    className={`${className} !bg-gray-300 !text-gray-600 dark:!bg-white/15 dark:!text-gray-400 hover:!opacity-100`}
                >
                    <Lock className="h-5 w-5 min-[1152px]:h-4 min-[1152px]:w-4" aria-hidden="true" />
                    <span className={label}>{ADD_PROPERTY_LABEL}</span>
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72 p-3">
                <DropdownMenuLabel className="p-0 text-sm font-semibold">Adding properties is paused</DropdownMenuLabel>
                <p className="mt-1 text-sm text-muted-foreground">{lock.message}</p>
                <DropdownMenuItem asChild className="mt-3 justify-center rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white focus:bg-primary-hover focus:text-white">
                    <Link href={BILLING_HREF}>Go to billing</Link>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

interface PageHeaderProps {
    /** The page's entry in lib/page-meta.ts. */
    meta: PageMeta
    /** On /profile the profile button is the current page. */
    isProfilePage?: boolean
    onToggleSidebar?: () => void
}

/** Stored name first (instant), then the shared /api/auth/user/me answer (no extra request). */
export function useUserName() {
    const [storedName] = useState(() => getStoredUserInfo().name ?? "")
    const { data: user, isLoading } = useCurrentUser()
    const fullName = (user ? `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim() : "") || storedName
    return userNameView(fullName, isLoading)
}

function userNameView(fullName: string, isLoading: boolean) {
    const parts = fullName.split(" ").filter(Boolean)
    const initials = (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : fullName.slice(0, 2)).toUpperCase()
    return {
        firstName: parts[0] ?? null,
        fullName,
        displayName: fullName || (isLoading ? "…" : "User"),
        initials: initials || "U",
    }
}

export type UserNameView = ReturnType<typeof userNameView>

const noSubscription = () => () => {}

/** Only the stored name, without a request: for the frame shown before access is known (safe to prerender). */
export function useStoredUserName(): UserNameView {
    return userNameView(useSyncExternalStore(noSubscription, () => getStoredUserInfo().name ?? "", () => ""), true)
}

/** The one header for every signed-in page: title and breadcrumb from the route config, the same controls on the right. */
export function PageHeader(props: PageHeaderProps) {
    return <PageHeaderView {...props} user={useUserName()} AddProperty={AddPropertyControl} />
}

/** The header itself; it reads nothing, so it can also show while access is still being checked. */
export function PageHeaderView({ meta, isProfilePage = false, onToggleSidebar, user, AddProperty = AddPropertyLink }: PageHeaderProps & { user: UserNameView; AddProperty?: ComponentType<AddPropertyProps> }) {
    const { firstName, fullName, displayName, initials } = user
    const title = headerTitle(meta, firstName)
    // Below xl only the avatar shows, so the link is named here rather than by its text.
    const profileLabel = fullName ? `${fullName} – View profile` : "View profile"
    const breadcrumb = meta.breadcrumb ?? []
    const parent = breadcrumb[breadcrumb.length - 1]
    const showAddProperty = !meta.hideAddProperty

    return (
        <div className="w-full flex-none bg-header border-b border-header-border">
            {/* Mobile: logo, add property and menu; the title is announced, the logo shown. */}
            <div className="flex lg:hidden items-center justify-between px-4 py-3">
                {meta.eyebrow ? (
                    <div className="min-w-0 pr-2">
                        <p className="text-xs text-header-muted">{meta.eyebrow}</p>
                        <h1 className="text-2xl font-bold text-header-foreground">{title}</h1>
                    </div>
                ) : <>
                    <h1 className="sr-only">{title}</h1>
                    <Image
                        src="/logo-dark.svg"
                        alt="Viano Systems"
                        width={155}
                        height={52}
                        priority
                        className="h-11 w-auto dark:hidden"
                    />
                    <Image
                        src="/Logo.svg"
                        alt="Viano Systems"
                        width={155}
                        height={52}
                        priority
                        className="h-11 w-auto hidden dark:block"
                    />
                </>}
                <div className="flex items-center gap-2.5">
                    {showAddProperty && (
                        <AddProperty
                            className="inline-flex items-center justify-center gap-2 h-11 w-11 sm:w-auto sm:px-4 rounded-xl bg-primary text-white font-semibold text-sm hover:opacity-90 transition-opacity"
                            label="hidden sm:inline"
                        />
                    )}
                    {isProfilePage && (
                        <Link href="/profile" aria-label={profileLabel} aria-current="page"
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-header-avatar text-header-foreground text-sm font-semibold ring-2 ring-primary focus-visible:outline-none focus-visible:ring-offset-2">
                            {initials}
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={onToggleSidebar}
                        aria-label="Open menu"
                        className="h-11 w-11 flex items-center justify-center rounded-xl text-gray-900 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
                    >
                        <Menu className="h-6 w-6" aria-hidden="true" />
                    </button>
                </div>
            </div>
            {parent && (
                <div className="lg:hidden px-4 pb-2 -mt-1">
                    <Link
                        href={parent.href}
                        aria-label={`Back to ${parent.label}`}
                        className="inline-flex min-h-8 items-center gap-1 rounded-sm text-[13px] text-header-muted hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        <span aria-hidden="true" className="text-base leading-none">‹</span>
                        {parent.label}
                    </Link>
                </div>
            )}

            {/*
              Desktop: one row at every width, always 102px tall (22px padding + the 58px title block).
              The title gives way (ellipsis) and the controls compact: below 1280px a 24px title and
              avatar-only profile; below 1152px an icon-only "Add New Property".
            */}
            <header className="hidden lg:flex flex-nowrap items-center justify-between gap-4 px-8 py-[22px]">
                {/* Fixed height, so the header is the same with or without a breadcrumb. */}
                <div className="flex min-h-[58px] min-w-0 flex-1 flex-col justify-center">
                    {meta.eyebrow && <p className="mb-1 text-[13px] text-header-muted">{meta.eyebrow}</p>}
                    {breadcrumb.length > 0 && (
                        // Inline: responsive.css gives every nav a 48px min-height on short landscape screens.
                        <nav aria-label="Breadcrumb" className="mb-1 min-w-0" style={{ minHeight: 0 }}>
                            <ol className="flex flex-nowrap items-center text-[13px] leading-[18px] font-normal text-header-muted">
                                {breadcrumb.map(crumb => (
                                    <li key={crumb.href} className="flex flex-none items-center">
                                        <Link
                                            href={crumb.href}
                                            className="rounded-sm text-header-muted no-underline hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                        >
                                            {crumb.label}
                                        </Link>
                                        <span aria-hidden="true" className="mx-1">›</span>
                                    </li>
                                ))}
                                <li aria-current="page" className="min-w-0 truncate">{title}</li>
                            </ol>
                        </nav>
                    )}
                    <h1
                        title={title}
                        className="truncate text-[24px] leading-8 xl:text-[30px] xl:leading-9 font-bold tracking-[-0.01em] text-header-foreground"
                    >
                        {title}
                    </h1>
                </div>

                <div className="flex flex-none items-center gap-4">
                    <ThemeToggle variant="light" />
                    {showAddProperty && (
                        <AddProperty
                            className="inline-flex h-11 w-11 flex-none items-center justify-center gap-2 rounded-xl bg-primary text-[15px] font-semibold text-white hover:bg-primary-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-header min-[1152px]:w-auto min-[1152px]:px-5"
                            label="hidden min-[1152px]:inline"
                        />
                    )}
                    <Link
                        href="/profile"
                        aria-label={profileLabel}
                        aria-current={isProfilePage ? "page" : undefined}
                        className="group flex items-center gap-3 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-header"
                    >
                        <span
                            aria-hidden="true"
                            className={`flex h-10 w-10 flex-none items-center justify-center rounded-full border border-header-border bg-header-avatar text-sm font-semibold text-header-foreground transition-colors group-hover:border-primary ${isProfilePage ? "ring-2 ring-primary" : ""}`}
                        >
                            {initials}
                        </span>
                        <span className="hidden min-w-0 flex-col xl:flex">
                            <span className="max-w-[180px] truncate text-[15px] font-semibold leading-5 text-header-foreground">{displayName}</span>
                            <span className="text-xs leading-4 text-header-muted">View Profile</span>
                        </span>
                    </Link>
                </div>
            </header>
        </div>
    )
}
