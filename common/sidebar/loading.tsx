import { MessageSquare, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ThemeToggle } from "@/common/theme/theme-toggle";
import { activeNavId, NAV_ITEMS } from "./nav";

/** The sidebar before the account is known: the real menu, with placeholders for the plan and role. */
export function SidebarLoading({ pathname, userName }: { pathname: string; userName: string }) {
  const active = activeNavId(pathname);
  return (
    <div className="w-[260px] h-screen supports-[height:100dvh]:h-dvh bg-[#1F1F1F] flex flex-col text-white overflow-hidden">
      <div className="py-5 px-5 flex items-center gap-2 flex-shrink-0">
        <Image src="/Logo.svg" alt="Viano Systems" width={28} height={23} priority className="h-[50px] w-auto" />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-4">
        <nav className="space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon, href, badge }) => (
            <Link key={id} href={href} aria-current={active === id ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${active === id ? "bg-white/10 text-[#E8730A]" : "text-gray-400 hover:text-white hover:bg-white/5"}`}>
              <Icon size={18} aria-hidden="true" />
              <span className="flex-1 text-left">{label}</span>
              {badge && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-600 text-white">{badge}</span>}
            </Link>
          ))}
        </nav>
        <div className="mt-[22px] h-11 rounded-xl bg-white/10 motion-safe:animate-pulse" aria-hidden="true" />
      </div>
      <div className="px-3 pb-4 pt-2 flex-shrink-0 border-t border-white/5">
        <div className="mb-3 rounded-xl border border-white/10 bg-white/5 p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center flex-shrink-0"><MessageSquare size={16} className="text-gray-300" aria-hidden="true" /></div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white leading-tight">Text Alerts</p>
            <p className="text-xs text-gray-400 leading-snug">Get text updates and alerts from Viano</p>
          </div>
          <span className="h-6 w-11 flex-shrink-0 rounded-full bg-white/15 motion-safe:animate-pulse" aria-hidden="true" />
        </div>
        <div className="flex items-center justify-between px-2 mb-3">
          <span className="text-xs font-medium text-gray-400">Theme</span>
          <ThemeToggle variant="dark" className="w-9 h-9" />
        </div>
        <div className="w-full flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-gray-300 flex-shrink-0"><User size={18} aria-hidden="true" /></div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">{userName || "Account"}</p>
            <span className="mt-1 block h-3 w-20 rounded bg-white/10" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
}
