"use client";
import { Home, Building2, User, LogOut, Shield, Lock, LayoutDashboard, MessageSquare, Sparkles } from "lucide-react";
import { useRouter, usePathname } from 'next/navigation';
import { clearAuth, getStoredUserInfo } from '@/lib/api';
import { useCapabilities } from '@/components/billing/capabilities';
import { usePlanUpgrade } from '@/components/billing/use-plan-upgrade';
import { getBrokerContext } from '@/lib/brokerages';
import { formatUserRole, useCurrentUser } from '@/lib/current-user';
import { ThemeToggle } from '@/common/theme/theme-toggle';
import { useSmsConsent } from '@/common/sms-consent/sms-consent-provider';
import Image from 'next/image';
import { useState, useEffect, useRef } from 'react';

interface SidebarProps {
  onClose?: () => void;
  inactive?: boolean;
}

export default function Sidebar({ onClose, inactive = false }: SidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [storedName] = useState(() => getStoredUserInfo().name ?? '');
  const { data: currentUser } = useCurrentUser();
  const userName = currentUser ? `${currentUser.first_name ?? ''} ${currentUser.last_name ?? ''}`.trim() || storedName : storedName;
  // The same `role` field the profile page shows, through the same formatter.
  const userRole = formatUserRole(currentUser?.role);
  const [menuOpen, setMenuOpen] = useState(false);
  const { fundingSource, brokerageName } = useCapabilities();
  const [lockedHint, setLockedHint] = useState<string | null>(null);
  // Upgrade Plan: routes like everywhere else and hides on the top plan.
  const { upgrade: handleUpgrade, brokerAdmin, label: upgradeLabel, isTopPlan, modal: upgradeModal } = usePlanUpgrade();

  // Text-alerts (TCPA SMS consent) â€” shared context so the sidebar and profile
  // toggles stay in lockstep in real time.
  const {
    consent: smsConsent,
    loading: smsLoading,
    saving: smsSaving,
    error: smsError,
    toggleConsent: handleToggleSms,
  } = useSmsConsent();

  // Brokerage membership: fetched once per session (`membership: null` means none), shared by every
  // render of the sidebar. Re-read on navigation only hits the cache unless it was cleared (joining
  // or creating a brokerage clears it).
  const [brokerMember, setBrokerMember] = useState(false);
  useEffect(() => {
    let active = true;
    getBrokerContext().then(
      membership => { if (active) setBrokerMember(Boolean(membership)); },
      () => { if (active) setBrokerMember(false); },
    );
    return () => { active = false; };
  }, [pathname]);

  const menuItems = [
    ...(brokerMember ? [{ id: 'broker', label: 'Brokerage', icon: Building2, href: '/broker' }] : []),
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
    { id: "messages", label: "Messages", icon: MessageSquare, href: "/messages" },
    { id: "properties", label: "Manage Properties", icon: Building2, href: "/manage-properties" },
    { id: "shield", label: "Shield", icon: Shield, href: "/shield", badge: "BETA" },
    { id: "contractors", label: "Contractors", icon: Lock, href: "/contractors", locked: true, lockedNote: "Available on Pro" },
  ];

  const getActiveId = () => {
    if (pathname.startsWith('/broker')) return 'broker';
    if (pathname === '/dashboard' || pathname === '/') return 'dashboard';
    // The dashboard's "View all" pages.
    if (['/recent-alerts', '/requiring-action', '/top-appreciating-properties', '/upcoming-touchpoints'].some(p => pathname.startsWith(p))) return 'dashboard';
    if (pathname.startsWith('/messages')) return 'messages';
    if (pathname.startsWith('/manage-properties') || pathname.startsWith('/properties') || pathname.startsWith('/add-properties')) return 'properties';
    if (pathname.startsWith('/shield')) return 'shield';
    if (pathname.startsWith('/contractors')) return 'contractors';
    if (pathname.startsWith('/profile')) return 'profile';
    // Anything else (billing, a page that doesn't exist) highlights nothing.
    return null;
  };

  const activeItem = inactive ? null : getActiveId();

  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  const openMenu = () => {
    cancelClose();
    setMenuOpen(true);
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setMenuOpen(false), 150);
  };

  const handleLogout = () => {
    clearAuth();
    router.push('/login');
  };

  return (
    <div className="w-[260px] h-screen supports-[height:100dvh]:h-dvh bg-[#1F1F1F] flex flex-col text-white overflow-hidden">
      {/* Logo */}
      <div className="py-5 px-5 flex items-center gap-2 flex-shrink-0">
        <Image
          src="/Logo.svg"
          alt="Viano Systems"
          width={28}
          height={23}
          priority
          className="h-[50px] w-auto"
        />
      </div>

      {/* Main Nav â€” scrolls independently so the footer stays visible on short screens */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-4">
        <nav className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeItem === item.id;
            const hintId = `nav-locked-${item.id}`;
            const hintOpen = item.locked && lockedHint === item.id;
            return (
              <div
                key={item.id}
                onMouseEnter={item.locked ? () => setLockedHint(item.id) : undefined}
                onMouseLeave={item.locked ? () => setLockedHint(current => current === item.id ? null : current) : undefined}
              >
                <button
                  type="button"
                  aria-disabled={item.locked ? true : undefined}
                  aria-describedby={hintOpen ? hintId : undefined}
                  aria-expanded={item.locked ? hintOpen : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    if (item.locked) {
                      // Always show the note: hover (or a tap, which fires mouseenter first) has
                      // usually opened it already, so toggling here would hide it again.
                      setLockedHint(item.id);
                      return;
                    }
                    router.push(item.href);
                    onClose?.();
                  }}
                  onKeyDown={item.locked ? (e) => { if (e.key === 'Escape') setLockedHint(null); } : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-white/10 text-[#E8730A]"
                      : item.locked
                        ? "text-gray-400 cursor-not-allowed hover:bg-white/5"
                        : "text-gray-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Icon size={18} />
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.badge && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-600 text-white">
                      {item.badge}
                    </span>
                  )}
                  {item.locked && (
                    <span className="text-[10px] font-semibold text-gray-400">PRO</span>
                  )}
                </button>
                {hintOpen && (
                  <div id={hintId} role="note" className="mx-1 mt-1 mb-2 rounded-lg border border-white/10 bg-[#2A2A2A] px-3 py-2.5 text-xs text-gray-300">
                    <p>{item.lockedNote} — upgrade to unlock {item.label}.</p>
                    <button
                      type="button"
                      onClick={() => { setLockedHint(null); handleUpgrade(); }}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-[#E8730A] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#d1670a] transition-colors"
                    >
                      <Sparkles size={14} />
                      {brokerAdmin ? 'Brokerage plans' : fundingSource === 'brokerage' ? 'Ask your brokerage' : 'Upgrade'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Upgrade Plan, right under the links: opens the plans. Nothing to offer on the top plan. */}
        {(!isTopPlan || pathname === "/billing") && (
          <button
            type="button"
            onClick={handleUpgrade}
            aria-current={pathname === "/billing" ? "page" : undefined}
            style={pathname === "/billing" ? { outline: "2px solid var(--primary)", outlineOffset: "3px" } : undefined}
            className="mt-[22px] h-11 w-full flex items-center justify-center gap-2 rounded-xl px-4 bg-primary hover:bg-primary-strong transition-colors text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <Sparkles size={18} className="flex-shrink-0" aria-hidden="true" />
            {upgradeLabel}
          </button>
        )}
        {fundingSource === 'brokerage' && <p className="mt-4 px-2 text-xs text-gray-400">Paid access provided by {brokerageName}. Ask your administrator to adjust your allocation.</p>}
      </div>

      {/* Bottom Section - Profile card (hover or click to reveal menu) */}
      <div className="px-3 pb-4 pt-2 flex-shrink-0 border-t border-white/5">
        {/* Text Alerts toggle (TCPA SMS consent) */}
        <div className="mb-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center flex-shrink-0">
              <MessageSquare size={16} className="text-gray-300" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white leading-tight">Text Alerts</p>
              <p className="text-xs text-gray-400 leading-snug">Get text updates and alerts from Viano</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={smsConsent}
              aria-label="Receive automated property-alert text messages"
              onClick={handleToggleSms}
              disabled={smsSaving || smsLoading}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#E8730A]/40 disabled:opacity-60 disabled:cursor-not-allowed ${
                smsConsent ? 'bg-green-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  smsConsent ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          {smsError && (
            <p className="mt-2 text-[11px] text-red-400 leading-snug">{smsError}</p>
          )}
        </div>

        {/* Theme toggle */}
        <div className="flex items-center justify-between px-2 mb-3">
          <span className="text-xs font-medium text-gray-400">Theme</span>
          <ThemeToggle variant="dark" className="w-9 h-9" />
        </div>

        {/* Hover opens the menu for a mouse only: a tap fires enter (and leave) before its click,
            which would open and immediately toggle the menu shut. Taps use the click toggle. */}
        <div
          className="relative"
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') openMenu(); }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') scheduleClose(); }}
        >
          {/* Account menu - above the card, full card width, dark themed */}
          {menuOpen && (
            <div
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') openMenu(); }}
              onPointerLeave={(e) => { if (e.pointerType === 'mouse') scheduleClose(); }}
              className="absolute bottom-full left-0 right-0 mb-2 z-50 rounded-xl bg-[#2A2A2A] border border-white/10 shadow-xl p-1.5"
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  router.push('/profile');
                  onClose?.();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-gray-200 hover:bg-white/10 transition-colors"
              >
                <User size={16} />
                Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  handleLogout();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-red-400 hover:bg-red-500/10 transition-colors"
              >
                <LogOut size={16} />
                Log Out
              </button>
            </div>
          )}

          {/* Profile card - the trigger */}
          <button
            type="button"
            aria-label="Account menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            className={`w-full flex items-center gap-3 rounded-xl border border-white/10 p-3 text-left transition-colors ${menuOpen ? 'bg-white/10' : 'bg-white/5 hover:bg-white/10'}`}
          >
            <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-gray-300 flex-shrink-0">
              <User size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{userName || 'Account'}</p>
              {userRole ? <p className="text-xs text-gray-400 truncate">{userRole}</p> : <span className="mt-1 block h-3 w-20 rounded bg-white/10" aria-hidden="true" />}
            </div>
          </button>
        </div>
      </div>

      {upgradeModal}
    </div>
  );
}
