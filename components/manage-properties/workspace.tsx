"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams, useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronRight, Search } from "lucide-react";
import { useOpportunities, useRequiringAction, useUpcomingTouchpoints, useOutreachMonth } from "@/lib/dashboard-data";
import { useCapabilities } from "@/components/billing/capabilities";
import { todayISO, shiftMonth } from "@/lib/outreach-dates";
import { clientAddress, clientStatus, initials, overdueCount, setupStatuses, shortDate, type ClientProperty } from "@/lib/properties-view";
import type { CMAResponse } from "@/lib/api";
import { Sheet, Chip, PanelError } from "./workspace-ui";
import { isTwoSided } from "./property-link";
import { PersonRowsSkeleton, PropertyDetailSkeleton } from "@/components/skeletons/pages"
import "./workspace.css";
const sorts = [["next", "Next message"], ["name", "Name A–Z"], ["recent", "Recently added"], ["value", "Home value"]];
export function PropertiesWorkspace({ properties, selectedId, isLoading, error, onRetry, cmaMap, children }: {
  properties: ClientProperty[];
  selectedId: string | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  cmaMap: Map<string, CMAResponse>;
  children: ReactNode;
}) {
  const router = useRouter(), params = useSearchParams(), pathname = usePathname(), route = useParams<{
    id?: string;
  }>();
  const base = pathname.startsWith("/manage-properties") ? "/manage-properties" : "/properties";
  const { capabilities } = useCapabilities();
  const attention = useRequiringAction(), upcoming = useUpcomingTouchpoints(365), gains = useOpportunities(capabilities.property_valuation?.allowed === true);
  const [today] = useState(todayISO);
  const monthQueue = useOutreachMonth();
  const nextQueue = useOutreachMonth(shiftMonth(today.slice(0, 7), 1));
  const q = params.get("q") ?? "", filter = params.get("filter") ?? (params.get("status") === "Draft" ? "pending" : "all"), sort = params.get("sort") ?? "next", state = params.get("state") ?? "";
  const [draft, setDraft] = useState({ value: q, source: q }), [sortOpen, setSortOpen] = useState(false);
  const search = draft.source === q ? draft.value : q;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const href = (patch: Record<string, string | null>, path = pathname) => {
    const next = new URLSearchParams(params.toString());
    next.delete("property");
    next.delete("status");
    for (const [k, v] of Object.entries(patch)) {
      if (v == null)
        next.delete(k);
      else
        next.set(k, v);
    }
    return `${path}?${next}`;
  };
  const update = (patch: Record<string, string | null>) => {
    if (timer.current)
      clearTimeout(timer.current); window.history.pushState(null, "", href(patch));
  };
  useEffect(() => () => {
    if (timer.current)
      clearTimeout(timer.current);
  }, []);
  // Cancel a pending keystroke on Back/Forward; it must never overwrite restored URL state.
  useEffect(() => {
    if (timer.current)
      clearTimeout(timer.current);
  }, [q]);
  useEffect(() => {
    const restore = () => {
      if (timer.current)
        clearTimeout(timer.current); const value = new URLSearchParams(window.location.search).get("q") ?? ""; setDraft({ value, source: value });
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const nextDates = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of upcoming.data?.touchpoints ?? []) {
      const day = item.scheduled_for?.slice(0, 10);
      if (day && day >= today && (!map.has(item.property_id) || day < map.get(item.property_id)!))
        map.set(item.property_id, day);
    }
    for (const item of [...(monthQueue.data?.items ?? []), ...(nextQueue.data?.items ?? [])]) {
      const day = item.outreach_on;
      if (day && day >= today && (!map.has(item.property_id) || day < map.get(item.property_id)!)) map.set(item.property_id, day);
    }
    return map;
  }, [upcoming.data, monthQueue.data, nextQueue.data, today]);
  const dueThisMonth = new Set((monthQueue.data?.items ?? []).filter(item => item.outreach_on.startsWith(today.slice(0, 7))).map(item => item.property_id));
  const attentionMap = new Map((attention.data ?? []).map(p => [p.property_id, Array.isArray(p.flagged_systems) ? overdueCount(p.flagged_systems) : null]));
  const gainMap = new Map((gains.data?.properties ?? []).map(p => [p.property_id, p.appreciation_amount]));
  const states = [...new Set(properties.map(p => p.state).filter((s): s is string => !!s))].sort();
  const filtered = properties.filter(p => {
    if (state && p.state !== state)
      return false;
    if (q && ![p.name, p.clientName, p.city, p.state, p.location].join(" ").toLowerCase().includes(q.toLowerCase()))
      return false;
    if (filter === "attention")
      return attentionMap.get(p.id) === null || (attentionMap.get(p.id) ?? 0) > 0;
    if (filter === "pending")
      return p.isDraft || setupStatuses.has(p.detailedStatus);
    if (filter === "message")
      return dueThisMonth.has(p.id) || nextDates.get(p.id)?.startsWith(today.slice(0, 7));
    return true;
  }).sort((a, b) => {
    if (sort === "name")
      return (a.clientName ?? "").localeCompare(b.clientName ?? "");
    if (sort === "recent")
      return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
    if (sort === "value")
      return (cmaMap.get(b.id)?.price ?? -1) - (cmaMap.get(a.id)?.price ?? -1);
    return (nextDates.get(a.id) ?? "9999").localeCompare(nextDates.get(b.id) ?? "9999") || (a.clientName ?? "").localeCompare(b.clientName ?? "");
  });
  const pages = Math.max(1, Math.ceil(filtered.length / 8)), rawPage = Number(params.get("page")), page = Math.min(pages, Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1);
  const visible = filtered.slice((page - 1) * 8, page * 8), mobileVisible = filtered.slice(0, page * 8);
  const firstId = visible[0]?.id;
  const selectionValid = filtered.some(p => p.id === selectedId);
  useEffect(() => {
    if (!isLoading && !upcoming.isLoading && !route.id && firstId && (!selectedId || !selectionValid)) {
      const next = new URLSearchParams(params.toString());
      next.set("id", firstId);
      next.delete("property");
      window.history.replaceState(null, "", `${base}?${next}`);
    }
  }, [isLoading, route.id, firstId, selectedId, params, router, base, selectionValid, upcoming.isLoading]);
  const filters = [["all", `All clients · ${properties.length}`, `All · ${properties.length}`], ["attention", "Needs attention", "Needs attention"], ["message", "Message due this month", "Message due"], ["pending", "Pending setup", "Pending setup"]];
  const searchField = <label className="property-search">
    <Search size={18} aria-hidden="true" />
    <input
      aria-label="Search client, address or city"
      placeholder="Search client, address or city"
      value={search}
      onChange={e => {
        const value = e.target.value;
        setDraft({ value, source: q });
        if (timer.current)
          clearTimeout(timer.current);
        timer.current = setTimeout(() => window.history.pushState(null, "", href({ q: value || null, page: "1", id: null })), 250);
      }} />
  </label>;
  const rows = (items: ClientProperty[]) => items.map(p => {
    const chip = clientStatus(p, attentionMap.has(p.id) ? attentionMap.get(p.id)! : 0, nextDates.get(p.id), gainMap.get(p.id), today);
    // Unknown attention/message data must not claim that everything is good.
    const showChip = !chip.fallback || (!!attention.data && !!upcoming.data);
    return <Link
      key={p.id}
      href={href({ id: p.id }, `${base}/${encodeURIComponent(p.id)}`)}
      aria-current={p.id === selectedId ? "true" : undefined}
      className="property-row"
      onClick={e => {
        if (isTwoSided() && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          update({ id: p.id });
        }
      }}>
      <span aria-hidden="true" className="property-avatar">
        {initials(p.clientName ?? "")}
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block truncate text-[15px] md:text-sm">
          {p.clientName || p.name}
        </strong>
        <span className="block truncate text-xs text-ink-muted">
          {clientAddress(p)}
        </span>
        {p.isTransferred && <span className="text-xs text-ink-muted">Transferred</span>}
      </span>
      <span className="shrink-0 text-right">
        {showChip && <span className={chip.fallback ? "hidden md:inline" : ""}>
          <Chip {...chip} />
        </span>}
        {nextDates.has(p.id) && <small className="hidden md:block mt-1 text-[10px] text-ink-muted">{`Next msg ${shortDate(nextDates.get(p.id)!)}`}
        </small>}
      </span>
      <ChevronRight size={16} className="shrink-0 text-ink-muted md:hidden" />
    </Link>;
  });
  const failures = [[attention, "System status"], [upcoming, "Message dates"], [gains, "Appreciation"], [monthQueue, "Current month messages"], [nextQueue, "Next month messages"]] as const;
  return <div className={`property-workspace ${route.id ? "property-route" : ""}`}>

    {!route.id && <>
      <h2 className="text-2xl font-extrabold md:hidden">Properties</h2>
      <div className="md:hidden">
        {searchField}
      </div>
      <div className="property-toolbar">
        <div className="property-filters">
          {filters.map(([key, label, mobile]) => <button key={key} aria-pressed={filter === key} onClick={() => update({ filter: key, page: "1", id: null })}>
            {key === "attention" && <span className="mr-1 text-chip-red-ink" aria-hidden="true">●</span>}
            <span className="hidden md:inline">
              {label}
            </span>
            <span className="md:hidden">
              {mobile}
            </span>
          </button>)}
        </div>
        <div className="hidden md:flex flex-wrap gap-2">
          <select aria-label="State" value={state} onChange={e => update({ state: e.target.value || null, page: "1", id: null })}>
            <option value="">All states</option>
            {states.map(s => <option key={s}>
              {s}
            </option>)}
          </select>
          <select aria-label="Sort clients" value={sort} onChange={e => update({ sort: e.target.value, page: "1", id: null })}>
            {sorts.map(([v, l]) => <option key={v} value={v}>{`Sort: ${l}`}
            </option>)}
          </select>
        </div>
      </div>
    </>}


    <div className="property-split">

      {!route.id && <section className="property-list" aria-label="Clients">
        <div className="hidden md:block mb-3">
          {searchField}
        </div>
        <div className="flex justify-between items-center px-4 py-2 text-[13px] text-ink-muted md:hidden">
          <span>
            {`${filtered.length} clients`}</span>
          <button className="min-h-11" onClick={() => setSortOpen(true)}>{`Sort: ${sorts.find(s => s[0] === sort)?.[1]} `}▾</button>
        </div>


        {failures.map(([request, label]) => request.error ? <PanelError key={label} label={`${label} unavailable`} retry={request.refresh} /> : null)}


        <div className="property-rows">
          {isLoading ? <PersonRowsSkeleton label="Loading clients" /> : error ? <PanelError label={error} retry={onRetry} /> : filtered.length ? <>
            <div className="hidden md:block">
              {rows(visible)}
            </div>
            <div className="md:hidden">
              {rows(mobileVisible)}
            </div>
          </> : <div className="py-16 px-4 text-center text-sm text-ink-muted">
            {properties.length ? <>No clients match.
              <button className="property-link block mx-auto" onClick={() => { setDraft({ value: "", source: "" }); update({ q: null, filter: null, state: null, page: "1", id: null }); }}>Clear filters</button>
            </> : <Link className="property-primary" href="/manage-properties/add-properties">Add your first property</Link>}
          </div>}
        </div>


        {!isLoading && filtered.length > 0 && <footer className="property-footer">
          <span>{`Showing ${visible.length} of ${filtered.length}`}
          </span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => update({ page: String(page - 1), id: null })}>Previous</button>
            <button disabled={page >= pages} onClick={() => update({ page: String(page + 1), id: null })}>Next</button>
          </div>
        </footer>}


        {page < pages && <div className="md:hidden">
          <button className="property-secondary m-4 w-[calc(100%-32px)]" onClick={() => update({ page: String(page + 1) })}>Load more</button>
        </div>}

      </section>}


      {(route.id || isLoading || (filtered.length > 0 && children)) && <section aria-label="Property detail" className="property-detail">
        {route.id && <Link className="property-back" href={href({}, base)}>‹ Properties</Link>}
        {isLoading ? <PropertyDetailSkeleton /> : error ? <PanelError label={error} retry={onRetry} /> : children || <p className="p-6">Property not found.</p>}
      </section>}

    </div>


    {sortOpen && <Sheet title="Sort clients" close={() => setSortOpen(false)}>
      {sorts.map(([v, l]) => <button
        key={v}
        className="property-sheet-option"
        aria-pressed={sort === v}
        onClick={() => { update({ sort: v, page: "1", id: null }); setSortOpen(false); }}>
        {l}
        {sort === v ? " ✓" : ""}
      </button>)}
    </Sheet>}

  </div>;
}
