import type { Metadata } from "next"

/**
 * Every signed-in page's header (title, breadcrumb, "Add New Property") and browser-tab title.
 * Plain data with no runtime imports, so the server layouts (metadata) and the client header share it.
 */

export interface Crumb {
    label: string
    href: string
}

export interface PageMeta {
    /** The header's h1. */
    title: string
    eyebrow?: string
    /** Parent pages, shown above the title on sub-pages (and as the mobile back link). */
    breadcrumb?: Crumb[]
    /** Hides "Add New Property" (on the page that adds one). */
    hideAddProperty?: boolean
    /** The h1 greets the user by first name (the tab still says the title). */
    greeting?: boolean
}

export const SITE_NAME = "Viano"
export const TITLE_TEMPLATE = `%s · ${SITE_NAME}`

const DASHBOARD: Crumb = { label: "Dashboard", href: "/dashboard" }
const MESSAGES: Crumb = { label: "Messages", href: "/messages" }
const MANAGE_PROPERTIES: Crumb = { label: "Manage Properties", href: "/manage-properties" }

export const NOT_FOUND: PageMeta = { title: "Page not found" }

const PAGES: Record<string, PageMeta> = {
    "/dashboard": { title: "Dashboard", greeting: true },
    "/messages": { title: "Messages" },
    "/messages/contacted": { title: "Recently Contacted", breadcrumb: [MESSAGES] },
    "/messages/celebrations": { title: "Reconnection Opportunities", breadcrumb: [MESSAGES] },
    "/properties": { title: "Manage Properties" },
    "/manage-properties": { title: "Manage Properties" },
    "/manage-properties/add-properties": { title: "Add Property", breadcrumb: [MANAGE_PROPERTIES], hideAddProperty: true },
    "/shield": { title: "Shield" },
    "/contractors": { title: "Contractors", eyebrow: "Choose a client and a service, then copy a ready-to-send list" },
    "/profile": { title: "Profile" },
    "/requiring-action": { title: "Properties Requiring Attention", breadcrumb: [DASHBOARD] },
    "/top-appreciating-properties": { title: "Top Appreciating Properties", breadcrumb: [DASHBOARD] },
    "/recent-alerts": { title: "Property Alerts", breadcrumb: [DASHBOARD] },
    "/upcoming-touchpoints": { title: "Upcoming Touchpoints", breadcrumb: [DASHBOARD] },
    "/billing": { title: "Plans & billing" },
    "/broker": { title: "Brokerage" },
}

/** Sections whose sub-paths are the same page (brokerage tabs, billing results, the message redirect). */
const SECTIONS: [prefix: string, page: string][] = [
    ["/properties/", "/properties"],
    ["/manage-properties/", "/manage-properties"],
    ["/broker/", "/broker"],
    ["/billing/", "/billing"],
    ["/messages/property/", "/messages"],
]

function routeFor(pathname: string): string | undefined {
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname
    if (PAGES[path]) return path
    return SECTIONS.find(([prefix]) => path.startsWith(prefix))?.[1]
}

/** The page's header settings; unknown paths get "Page Not Found". */
export function pageMetaFor(pathname: string, searchParams?: { get(name: string): string | null } | null): PageMeta {
    const route = routeFor(pathname)
    if (!route) return NOT_FOUND
    // A saved draft (?draft=) is the review step, which returns to the drafts list.
    if (route === "/manage-properties/add-properties" && searchParams?.get("draft")) {
        return { ...PAGES[route], title: "Review Property", breadcrumb: [{ ...MANAGE_PROPERTIES, href: "/manage-properties?status=Draft" }] }
    }
    if (/^\/manage-properties\/[^/]+\/edit$/.test(pathname)) return { title: "Edit Property", breadcrumb: [MANAGE_PROPERTIES] }
    return PAGES[route]
}

/** The header's h1: the dashboard greets by first name. */
export function headerTitle(meta: PageMeta, firstName?: string | null): string {
    if (!meta.greeting) return meta.title
    return firstName ? `Welcome Back, ${firstName}!` : "Welcome Back!"
}

/** "{Page} · Viano" for the browser tab. */
export function documentTitleFor(pathname: string): string {
    return TITLE_TEMPLATE.replace("%s", pageMetaFor(pathname).title)
}

/**
 * A segment's metadata. The title is absolute (so it never depends on a parent layout) and keeps
 * the template for nested segments: a plain string here would drop "· Viano" from every child.
 */
function metadataFor(meta: PageMeta): Metadata {
    return { title: { absolute: TITLE_TEMPLATE.replace("%s", meta.title), template: TITLE_TEMPLATE } }
}

export function pageMetadata(pathname: string): Metadata {
    return metadataFor(pageMetaFor(pathname))
}

export const notFoundMetadata: Metadata = metadataFor(NOT_FOUND)
