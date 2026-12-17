"use client";
import Link from "next/link";
import { useState } from "react";
import { MessageSquare, MoreHorizontal, Pencil, Info, Wrench, Plus, RefreshCw, LockKeyhole } from "lucide-react";
import { documentAPI, systemsAPI, propertyAPI, processAPI, outreachAPI, verificationAPI, type CMAResponse, type SystemResponse } from "@/lib/api";
import { StatusBadge } from "@/components/broker/broker-ui";
import { useKeyedRequest } from "@/lib/use-keyed-request";
import { useOutreachContacted, useUpcomingTouchpoints } from "@/lib/dashboard-data";
import { useCapabilities } from "@/components/billing/capabilities";
import { formatDay, todayISO, shiftMonth } from "@/lib/outreach-dates";
import { daysBetween, typeChip } from "@/lib/dashboard-view";
import { initials, shortDate } from "@/lib/properties-view";
import { formatIsoDate } from "@/lib/system-status";
import { verificationMessage } from "@/lib/verification-flow";
import { Chip, PanelError, Sheet, SkeletonRows } from "../workspace-ui";
import { AddManualSystemModal } from "./add-manual-system-modal";
import { EditSystemModal } from "./edit-system-modal";
import { DeleteSystemModal } from "./delete-system-modal";
import { ResetModal } from "./reset-modal";
import { SetAgeModal } from "./set-age-modal";
import { HistoryModal } from "./history-modal";
import { SystemsList } from "./systems-list";
import { SystemsModal } from "./systems-modal";

import { PermitNotices } from "./permit-notices";
import { VerificationPanel } from "../verification-panel";
import { PendingReplacements } from "../onboarding/replacements";
import { OnboardingSummary } from "../onboarding/summary";
interface PropertyDetailData {
  id: string;
  name: string;
  address: string;
  location: string;
  type: string;
  client: string;
  closingDays: number;
  status: string;
  documentsSubmitted: number;
  documentsTotal: number;
  aiAnalysisProgress: number;
  totalIssues: number;
  criticalIssues: number;
  statusMessage?: string;
  processId?: string;
  createdAt?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  isDraft?: boolean;
  isTransferred?: boolean;
  brokerageStatus?: 'stored' | 'broker_hold';
  transferredAt?: string | null;
}
interface PropertyDetailPanelProps {
  property: PropertyDetailData;
  /** Stored CMA for this property from the batch endpoint; null when no valuation exists yet. */
  cma?: CMAResponse | null;
  /** True while the parent's batch CMA fetch is still in flight (shows a skeleton). */
  cmaLoading?: boolean;
  cmaError?: boolean;
  onRetryCma?: () => void;
  /** Called with the fresh valuation after a manual "Get latest value" refresh. */
  onCmaRefreshed?: (cma: CMAResponse) => void;
  onClose: () => void;
  onEdit?: () => void;
  onDownload?: () => void;
  onDelete?: () => void;
  onContinueSetup?: () => void;
  onShowToast?: (message: string, type: 'success' | 'error') => void;
}
export function PropertyDetailPanel({ property, cma, cmaLoading, cmaError, onRetryCma, onCmaRefreshed, onEdit, onDownload, onDelete, onContinueSetup, onShowToast }: PropertyDetailPanelProps) {
  const { capabilities, loading: accessLoading } = useCapabilities();
  const [tab, setTab] = useState("overview"), [more, setMore] = useState(false), [add, setAdd] = useState(false);
  const [action, setAction] = useState<{
    kind: string;
    system: SystemResponse;
  } | null>(null);
  const [systemsOpen, setSystemsOpen] = useState(false);
  const [today] = useState(todayISO), [refreshing, setRefreshing] = useState(false);
  const brokerageStatus = property.brokerageStatus;
  const readOnly = Boolean(property.isTransferred || brokerageStatus);
  const valueLoading = accessLoading || cmaLoading || refreshing;
  const refreshCma = async () => {
    if (refreshing || readOnly || !capabilities.property_valuation?.allowed) return;
    setRefreshing(true);
    try {
      const updatedCma = await propertyAPI.refreshCMA(property.id);
      onCmaRefreshed?.(updatedCma);
      setMore(false);
    } catch {
      onShowToast?.("Could not refresh home value", "error");
    } finally {
      setRefreshing(false);
    }
  };
  const facts = useKeyedRequest(property.id, () => propertyAPI.getProperty(property.id, Boolean(brokerageStatus)));
  const systemsReq = useKeyedRequest(property.isDraft ? null : property.id, () => systemsAPI.getSystems(property.id, undefined, Boolean(brokerageStatus)));
  const docs = useKeyedRequest(property.id, () => documentAPI.getPropertyDocuments(property.id, Boolean(brokerageStatus)));
  const month = useKeyedRequest(readOnly ? null : property.id, () => outreachAPI.getPropertyMonth(property.id));
  const nextMonth = useKeyedRequest(readOnly ? null : property.id + ':next', () => outreachAPI.getPropertyMonth(property.id, shiftMonth(today.slice(0, 7), 1)));
  const sent = useOutreachContacted();
  const upcoming = useUpcomingTouchpoints(365);
  const schedule = useKeyedRequest(property.processId ?? null, () => processAPI.getMessages(property.processId!));
  const permit = useKeyedRequest(property.isDraft || readOnly ? null : property.id, () => verificationAPI.getStatus(property.id));
  const systems = systemsReq.data ?? [];
  const scheduled = [...(month.data?.items ?? []), ...(nextMonth.data?.items ?? [])].filter((v, i, a) => a.findIndex(x => x.item_id === v.item_id) === i).sort((a, b) => a.outreach_on.localeCompare(b.outreach_on));
  const next = scheduled[0];
  const futureSchedule = schedule.data?.filter(m => m.scheduled_for && !['sent', 'completed', 'delivered', 'withdrawn', 'superseded'].includes(m.status)).map(m => ({ property_id: property.id, message_id: m.message_id, scheduled_for: m.scheduled_for!, alert_type: m.realtor_alert?.title || m.trigger || m.message_text, trigger: m.realtor_alert?.body?.realtor_context || m.trigger }));
  const later = (futureSchedule ?? upcoming.data?.touchpoints ?? []).filter(m => m.property_id === property.id && m.scheduled_for.slice(0, 7) > shiftMonth(today.slice(0, 7), 1)).sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for));
  const contacts = (sent.data?.items ?? []).filter(m => m.property_id === property.id);
  const first = property.client.trim().split(/\s+/)[0] || "client";
  const messageHref = `/messages?view=client&property=${encodeURIComponent(property.id)}&client=${encodeURIComponent(property.id)}`;
  const itemHref = (id: string, date: string) => `/messages?month=${date.slice(0, 7)}&id=${encodeURIComponent(id)}&property=${encodeURIComponent(property.id)}`;
  const address = [property.address, [property.city, property.state].filter(Boolean).join(", ") || property.location, property.zipCode].filter(Boolean).join(" · ");
  const changed = () => { setAction(null); setAdd(false); systemsReq.refresh(); month.refresh(); nextMonth.refresh(); permit.refresh(); onShowToast?.("Systems updated", "success"); };
  const factsCells = [
    cma && { label: "HOME VALUE", value: new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(cma.price), note: [cma.formatted || (Number.isFinite(cma.low) && Number.isFinite(cma.high) ? `$${cma.low.toLocaleString()} – $${cma.high.toLocaleString()}` : null), cma.valued_at ? shortDate(cma.valued_at) : null].filter(Boolean).join(" · ") },
    property.type && { label: "TYPE", value: property.type },
    facts.data?.inspection_date && { label: "INSPECTION", value: formatDay(facts.data.inspection_date.slice(0, 10)) },
    (facts.data?.created_at || property.createdAt) && { label: "ON VIANO SINCE", value: formatDay((facts.data?.created_at || property.createdAt)!.slice(0, 10)) }
  ].filter(Boolean) as {
    label: string;
    value: string;
    note?: string;
  }[];
  if (!cma && (accessLoading || capabilities.property_valuation?.allowed)) {
    factsCells.unshift({
      label: "HOME VALUE",
      value: valueLoading ? "Loading estimate…" : cmaError ? "Couldn't load estimate" : "No estimate yet",
      note: valueLoading ? "This may take a few moments." : cmaError ? "Retry to check the home value." : readOnly ? "No saved valuation for this property." : "Request the latest home value using refresh.",
    });
  }
  const renderSystems = (all: boolean) => systemsReq.error ? <PanelError label="Couldn't load systems" retry={systemsReq.retry} /> : systemsReq.isLoading ? <SkeletonRows count={4} /> : systems.length === 0 ? <div className="property-inner-card border-dashed text-sm">
    <Wrench className="mb-3 text-ink-muted" size={24} />
    <p className="font-bold">No systems recorded yet</p>
    <p className="mt-2 text-ink-muted leading-relaxed">Add HVAC, water heater, roof and others so Viano can time alerts for {first}
      .</p>
    {!readOnly && !all && <button className="property-secondary mt-4 max-md:w-full" onClick={() => setAdd(true)}>+ Add system</button>}
  </div> : <SystemsList systems={systems} compact={!all} onSetAge={readOnly ? undefined : system => setAction({ kind: "age", system })} onEdit={readOnly ? undefined : system => setAction({ kind: "edit", system })} actions={s => [
    ...(!readOnly ? [
      {label: "Record replacement", onSelect: () => setAction({kind: "reset", system:s})},
      {label: "Set age", onSelect: () => setAction({kind: "age", system:s})},
      {label: "Delete", onSelect: () => setAction({kind: "delete", system:s}), destructive:true},
    ] : []),
    {label: "History", onSelect: () => setAction({kind: "history", system:s})},
  ]} />;
  const tabs = [["overview", "Overview"], ["systems", `Systems${systemsReq.data ? ` · ${systems.length}` : ""}`], ["messages", `Messages${month.data && nextMonth.data ? ` · ${scheduled.length + later.length + contacts.length}` : ""}`], ["documents", "Documents"]];
  return <div className="property-detail-content relative min-w-0">

    <header className="property-head">
      <div className="flex items-center gap-4 min-w-0 flex-1">
        <span aria-hidden="true" className="property-avatar">
          {initials(property.client)}
        </span>
        <div className="min-w-0">
          <h2 className="text-[22px] font-extrabold truncate">
            {property.client || property.address}
          </h2>
          <p className="text-sm text-ink-muted truncate" title={address}>
            {address}
          </p>
        </div>
      </div>
      <div className="flex gap-2 items-center max-md:w-full">
        {!brokerageStatus && <Link className="property-primary max-md:flex-1" href={messageHref}>
          <MessageSquare size={16} />
          {`Message ${first}`}
        </Link>}
        {(!readOnly || brokerageStatus) && <button className="property-secondary disabled:opacity-50" aria-label="Edit property" disabled={!!brokerageStatus} onClick={onEdit}>
          <Pencil size={16} />
          <span className="md:hidden">Edit</span>
        </button>}
        <button
          className="property-secondary max-md:absolute max-md:-top-[56px] max-md:right-0"
          aria-label="More actions"
          aria-haspopup="dialog"
          onClick={() => setMore(true)}>
          <MoreHorizontal size={20} />
        </button>
      </div>
    </header>


    {brokerageStatus && <section className="mx-6 my-3 space-y-2 rounded-xl border border-surface-border bg-note p-3 text-sm text-ink">
      <div className="flex flex-wrap items-center gap-2"><LockKeyhole size={16} aria-hidden /><StatusBadge status={brokerageStatus} /></div>
      <p className="font-bold">Read-only. This property is stored or awaiting a change by your brokerage.</p>
      <p className="text-ink-muted">Brokerage records must be preserved. Your broker can store or reassign this home from the brokerage portfolio.</p>
    </section>}
    {property.isTransferred && <p className="mx-6 my-3 rounded-xl bg-chip-gray p-3 text-sm text-chip-gray-ink">Transferred
      {property.transferredAt ? ` on ${formatIsoDate(property.transferredAt)}` : ""}
      . This property is read-only.</p>}


    {property.isDraft && <div className="px-6 pb-4">
      <Chip tone="gray" label="Setting up" />
      <button className="property-link ml-3" onClick={onContinueSetup}>Continue setup</button>
    </div>}


    {cmaError && onRetryCma && <div className="p-4">
      <PanelError label="Home value could not load" retry={onRetryCma} />
    </div>}


    {!!facts.error && <div className="p-4">
      <PanelError label="Property facts could not load" retry={facts.retry} />
    </div>}


    {(facts.isLoading || cmaLoading) && !factsCells.length ? <div aria-label="Loading property facts" className="h-24 m-4 rounded-xl bg-note animate-pulse" /> : !!factsCells.length && <div className="property-facts">
      {factsCells.map(f => <div className="property-fact" key={f.label}>
        <div className="flex items-center gap-2 mb-1">
          <p className="property-label">{f.label}</p>
          {f.label === "HOME VALUE" && !readOnly && capabilities.property_valuation?.allowed && <button
            type="button"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-note hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-50"
            aria-label={valueLoading ? "Loading home value" : "Refresh home value"}
            title={valueLoading ? "Loading home value" : "Refresh home value"}
            aria-busy={valueLoading}
            disabled={valueLoading}
            onClick={refreshCma}>
            <RefreshCw size={14} aria-hidden="true" className={valueLoading ? "animate-spin" : undefined} />
          </button>}
        </div>
        <p aria-live={f.label === "HOME VALUE" ? "polite" : undefined} className={`${f.label === "HOME VALUE" && cma ? "text-xl md:text-[22px]" : "text-sm"} font-extrabold`}>
          {f.value}
        </p>
        {f.note && <p className="text-[11px] text-ink-muted mt-1">
          {f.note}
        </p>}
        {f.label === "HOME VALUE" && cma && valueLoading && <p role="status" className="text-[11px] text-ink-muted mt-1">Updating estimate…</p>}
      </div>)}
    </div>}


    <div className="property-tabs-row">
    <div className="property-tabs" role="tablist" aria-label="Property sections">
      {tabs.map(([id, label], i) => <button
        key={id}
        id={`tab-${id}`}
        role="tab"
        aria-selected={tab === id}
        aria-controls={`panel-${id}`}
        tabIndex={tab === id ? 0 : -1}
        onClick={() => setTab(id)}
        onKeyDown={e => {
          const index = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i + tabs.length - 1) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1; if (index >= 0) {
            e.preventDefault();
            setTab(tabs[index][0]);
            document.getElementById(`tab-${tabs[index][0]}`)?.focus();
          }
        }}>
        {label}
      </button>)}
    </div>
    {tab === "systems" && !readOnly && <button className="property-tab-add" onClick={() => setAdd(true)}><Plus size={15} strokeWidth={2} aria-hidden /><span>Add system</span></button>}
    </div>

    <div
      key={tab}
      className="property-tab-content"
      role="tabpanel"
      id={`panel-${tab}`}
      aria-labelledby={`tab-${tab}`}
      tabIndex={0}>

      {tab === "overview" && <>
        <div className="property-overview">
          <section>
            <h3 className="property-label">NEXT MESSAGE</h3>
            {month.error ? <PanelError label="Messages could not load" retry={month.retry} /> : nextMonth.error ? <PanelError label="Upcoming messages could not load" retry={nextMonth.retry} /> : schedule.error && !next && !later.length ? <PanelError label="Message schedule could not load" retry={schedule.retry} /> : month.isLoading || nextMonth.isLoading || schedule.isLoading ? <SkeletonRows /> : <div className="property-inner-card">
              {next ? <>
                <div className="flex flex-wrap gap-2">
                  <Chip tone={next.outreach_on < today ? "red" : "amber"} label={`${shortDate(next.outreach_on)} · ${next.outreach_on < today ? `${-daysBetween(today, next.outreach_on)} days overdue` : `in ${daysBetween(today, next.outreach_on)} days`}`} />
                  <Chip {...typeChip(next.kind, next.priority)} />
                </div>
                <h4 className="mt-4 text-[15px] font-bold">
                  {next.title}
                </h4>
                {next.reason && <p className="mt-2 text-[13px] text-ink-muted leading-relaxed">
                  {next.reason}
                </p>}
                <Link className="property-primary mt-5 max-md:w-full" href={itemHref(next.item_id, next.outreach_on)}>Open message</Link>
              </> : later[0] ? <>
                <Chip tone="amber" label={shortDate(later[0].scheduled_for)} />
                <h4 className="mt-4 text-[15px] font-bold">
                  {later[0].alert_type}
                </h4>
                {later[0].trigger && <p className="mt-2 text-[13px] text-ink-muted">
                  {later[0].trigger}
                </p>}
                <Link className="property-primary mt-5 max-md:w-full" href={`${messageHref}&month=${later[0].scheduled_for.slice(0, 7)}`}>Open message</Link>
              </> : <p className="text-sm text-ink-muted">No messages scheduled.</p>}
            </div>}
            {(month.data?.items.length ?? 0) > 1 && <button className="property-link mt-1" onClick={() => setTab("messages")}>
              {`${month.data!.items.length - 1} more messages this month`}</button>}
          </section>
          <section>
            <div className="flex justify-between items-center">
              <h3 className="property-label">SYSTEMS</h3>
              {systems.length > 0 && <button className="property-link !min-h-0" onClick={() => setSystemsOpen(true)}>View all</button>}
            </div>
            {renderSystems(false)}
          </section>
        </div>


        {permit.error ? <div className="mt-5">
          <PanelError label="Permit status could not load" retry={permit.retry} />
        </div> : permit.data && <div className="mt-6 flex gap-3 rounded-2xl border border-surface-border bg-surface md:bg-note p-4 text-[13px] text-ink-muted">
          <Info size={18} className="shrink-0 text-primary" />
          <p>{"Permit check: "}
            {verificationMessage(permit.data.latest_request, permit.data.latest_request?.reason ?? permit.data.reason)}
          </p>
        </div>}


        {!brokerageStatus && <OnboardingSummary propertyId={property.id} />}

      </>}


      {tab === "systems" && <>
        {renderSystems(true)}
        <p className="mt-4 rounded-xl bg-note p-3 text-xs text-ink-muted">Ages and notes come from the home inspection report{facts.data?.inspection_date ? ` (${formatIsoDate(facts.data.inspection_date)})` : ""}. Manufacture dates and recorded replacements are labeled separately.</p>
        {!property.isDraft && !readOnly && <VerificationPanel propertyId={property.id} onResolved={systemsReq.refresh} />}

        {!!systems.length && <>
          {!readOnly && <PendingReplacements propertyId={property.id} refreshKey={systems} onResolved={systemsReq.refresh} />}
          <PermitNotices propertyId={property.id} systems={systems} onOpenHistory={system => setAction({ kind: "history", system })} />
        </>}
      </>}


      {tab === "messages" && <>
        <h3 className="property-label mb-3">SCHEDULED MESSAGES</h3>
        {month.error ? <PanelError label="Messages could not load" retry={month.retry} /> : month.isLoading ? <SkeletonRows /> : <>
          {scheduled.map(m => <div className="flex items-center gap-3 border-b border-surface-border py-3" key={m.item_id}>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-ink-muted">
                {formatDay(m.outreach_on)}
              </p>
              <p className="text-sm font-bold">
                {m.title}
              </p>
            </div>
            <Link className="property-link" href={itemHref(m.item_id, m.outreach_on)}>Open</Link>
          </div>)}
          {later.map(m => <div key={m.message_id} className="flex items-center gap-3 border-b border-surface-border py-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-ink-muted">
                {formatDay(m.scheduled_for.slice(0, 10))}
              </p>
              <p className="text-sm font-bold">
                {m.alert_type}
              </p>
            </div>
            <Link className="property-link" href={`${messageHref}&month=${m.scheduled_for.slice(0, 7)}`}>Open</Link>
          </div>)}
          {!scheduled.length && !later.length && <p className="text-sm text-ink-muted">No messages scheduled.</p>}
        </>}
        {!!nextMonth.error && <PanelError label="Next month's messages could not load" retry={nextMonth.retry} />}
        {!!upcoming.error && <PanelError label="Future messages could not load" retry={upcoming.refresh} />}
        {!!schedule.error && <PanelError label="Full message schedule could not load" retry={schedule.retry} />}
        <h3 className="property-label mt-6 mb-3">SENT MESSAGES</h3>
        {sent.error ? <PanelError label="Sent messages could not load" retry={sent.refresh} /> : sent.isLoading ? <SkeletonRows /> : contacts.length ? contacts.map(m => <div key={m.item_id} className="border-b border-surface-border py-3">
          <p className="text-sm font-bold">
            {m.title}
          </p>
          <p className="text-xs text-ink-muted">{`Sent ${formatDay(m.contacted_on)}`}
          </p>
        </div>) : <p className="text-sm text-ink-muted">No sent messages recorded.</p>}
      </>}


      {tab === "documents" && <>
        {docs.error ? <PanelError label="Documents could not load" retry={docs.retry} /> : docs.isLoading ? <SkeletonRows /> : docs.data?.length ? docs.data.map((d, index) => <div key={JSON.stringify([d.doc_id ?? d.doc_url, index])} className="flex items-center gap-3 border-b border-surface-border py-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">
              {d.doc_type === "4point" ? "4-point inspection" : d.doc_type === "home_inspection" ? "Home inspection" : d.doc_type}
            </p>
            {d.created_at && <p className="text-xs text-ink-muted">
              {formatDay(d.created_at.slice(0, 10))}
            </p>}
          </div>
          {/^https?:\/\//i.test(d.doc_url) && <a
            className="property-link"
            target="_blank"
            rel="noreferrer"
            href={d.doc_url}>Open</a>}
        </div>) : <p className="text-sm text-ink-muted">No documents uploaded.</p>}
      </>}

    </div>


    {more && <Sheet title="Property actions" close={() => setMore(false)}>
      {(!readOnly || brokerageStatus) && <button className="property-sheet-option disabled:opacity-50" disabled={!!brokerageStatus} onClick={() => { setMore(false); onEdit?.(); }}>Re-extract</button>}
      <button className="property-sheet-option" onClick={() => { setMore(false); onDownload?.(); }}>View report</button>
      {!readOnly && capabilities.property_valuation?.allowed && <button className="property-sheet-option" disabled={refreshing || cmaLoading} onClick={refreshCma}>
        {refreshing ? "Getting latest value…" : "Get latest value"}
      </button>}
      {(!readOnly || brokerageStatus) && <button className="property-sheet-option text-chip-red-ink disabled:opacity-50" disabled={!!brokerageStatus} onClick={() => { setMore(false); onDelete?.(); }}>Delete</button>}
      {brokerageStatus && <p className="px-3 py-2 text-sm text-ink-muted">Brokerage records must be preserved. Your broker can store or reassign this home from the brokerage portfolio.</p>}
    </Sheet>}


    {systemsOpen && <SystemsModal property={{ id: property.id, client: property.client, address }} onClose={() => setSystemsOpen(false)} onChanged={systemsReq.refresh} readOnly={readOnly} />}
    {add && <AddManualSystemModal propertyId={property.id} onClose={() => setAdd(false)} onSuccess={changed} />}





    {action?.kind === "edit" && <EditSystemModal
      propertyId={property.id}
      system={action.system}
      onClose={() => setAction(null)}
      onSuccess={changed} />}


    {action?.kind === "delete" && <DeleteSystemModal
      propertyId={property.id}
      system={action.system}
      onClose={() => setAction(null)}
      onSuccess={changed} />}


    {action?.kind === "reset" && <ResetModal
      propertyId={property.id}
      system={action.system}
      onClose={() => setAction(null)}
      onSuccess={changed} />}


    {action?.kind === "age" && <SetAgeModal
      propertyId={property.id}
      system={action.system}
      onClose={() => setAction(null)}
      onSuccess={changed} />}


    {action?.kind === "history" && <HistoryModal
      propertyId={property.id}
      system={action.system}
      onClose={() => setAction(null)}
      onUndoSuccess={changed} />}

  </div>;
}
