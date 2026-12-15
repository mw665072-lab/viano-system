"use client";

import { useEffect, useState } from "react";
import { getStoredUserInfo } from "@/lib/api";
import { useCurrentUser } from "@/lib/current-user";
import { firstName, greetingDate } from "@/lib/dashboard-view";
import { OutreachCard, OutreachCardMobile } from "@/components/dashboard/home/outreach-card";
import { PortfolioSnapshot, SnapshotTiles } from "@/components/dashboard/home/portfolio-snapshot";
import { NeedsAttentionCard, NeedsAttentionCardMobile } from "@/components/dashboard/home/needs-attention-card";
import { TopAppreciatingCard, TopAppreciatingCardMobile } from "@/components/dashboard/home/top-appreciating-card";
import { RecentAlertsCard } from "@/components/dashboard/home/recent-alerts-card";

function BrokerageJoinedNotice() {
  const [company, setCompany] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const name = sessionStorage.getItem('brokerageJoined')
      if (name) {
        sessionStorage.removeItem('brokerageJoined')
        setCompany(name)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])
  useEffect(() => {
    if (!company) return
    const timer = window.setTimeout(() => setCompany(''), 5000)
    return () => window.clearTimeout(timer)
  }, [company])
  return company ? <p role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-sm rounded-xl bg-ink px-4 py-3 text-page shadow-lg md:bottom-6">You&apos;ve joined {company}.</p> : null
}

/** The phone greeting uses the browser's local date and the account name. */
function Greeting() {
  const [local, setLocal] = useState<{ name: string; date: string } | null>(null);
  const { data: user } = useCurrentUser();
  useEffect(() => {
    const timer = window.setTimeout(() => setLocal({
      name: getStoredUserInfo().name ?? "",
      date: greetingDate(new Date()),
    }), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const name = user?.first_name?.trim() || firstName(local?.name ?? "");
  return (
    <div>
      <p className="min-h-[18px] text-[13px] leading-[18px] text-ink-muted">{local?.date}</p>
      <p className="mt-0.5 text-[24px] font-extrabold leading-8 text-ink">{name ? `Welcome back, ${name}` : "Welcome back"}</p>
    </div>
  );
}

/**
 * The dashboard. Each card reads its own data through the shared request cache, so the desktop and
 * phone layouts (one of them hidden by CSS) send one request per endpoint between them, and every
 * card loads, fails and retries on its own. Nothing waits for the feature-access check: only the
 * paid Top appreciating parts lock.
 */
export default function Home() {
  return (
    <div className="font-manrope min-h-full bg-page text-ink">
      <BrokerageJoinedNotice />
      {/* Desktop and tablet (768px and up). */}
      <div className="hidden md:flex flex-col gap-6 px-8 pt-7 pb-10">
        <div className="flex flex-wrap gap-6">
          <OutreachCard className="flex-[2_1_620px]" />
          <PortfolioSnapshot className="flex-[1_1_300px]" />
        </div>
        <div className="flex flex-wrap gap-6">
          <NeedsAttentionCard className="flex-[3_1_560px]" />
          <TopAppreciatingCard className="flex-[2_1_340px]" />
        </div>
        <RecentAlertsCard />
      </div>

      {/* Phones (below 768px). Recent alerts live in Messages there. */}
      <div className="md:hidden flex flex-col gap-[18px] px-4 pt-[18px] pb-6">
        <Greeting />
        <OutreachCardMobile />
        <SnapshotTiles />
        <NeedsAttentionCardMobile />
        <TopAppreciatingCardMobile />
      </div>
    </div>
  );
}
