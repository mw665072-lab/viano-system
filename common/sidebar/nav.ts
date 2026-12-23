import { Building2, LayoutDashboard, MessageSquare, Shield, Wrench, type LucideIcon } from "lucide-react"

export interface NavItem { id: string; label: string; icon: LucideIcon; href: string; badge?: string }

/** The agent menu, shared by the sidebar and the frame shown while the app loads. */
export const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
  { id: "messages", label: "Messages", icon: MessageSquare, href: "/messages" },
  { id: "properties", label: "Manage Properties", icon: Building2, href: "/manage-properties" },
  { id: "shield", label: "Shield", icon: Shield, href: "/shield", badge: "BETA" },
  { id: "contractors", label: "Contractors", icon: Wrench, href: "/contractors" },
]

export function activeNavId(pathname: string): string | null {
  if (pathname.startsWith("/broker")) return "broker"
  if (pathname === "/dashboard" || pathname === "/") return "dashboard"
  // The dashboard's "View all" pages.
  if (["/recent-alerts", "/requiring-action", "/top-appreciating-properties", "/upcoming-touchpoints"].some(p => pathname.startsWith(p))) return "dashboard"
  if (pathname.startsWith("/messages")) return "messages"
  if (pathname.startsWith("/manage-properties") || pathname.startsWith("/properties") || pathname.startsWith("/add-properties")) return "properties"
  if (pathname.startsWith("/shield")) return "shield"
  if (pathname.startsWith("/contractors")) return "contractors"
  if (pathname.startsWith("/profile")) return "profile"
  // Anything else (billing, a page that doesn't exist) highlights nothing.
  return null
}
