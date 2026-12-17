"use client"

import { AlertCircle, CheckCircle2 } from "lucide-react"
import { useRequiringAction } from "@/lib/dashboard-data"
import { attentionItems, attentionProperties, systemsOverdueLabel } from "@/lib/dashboard-view"
import { ButtonLink, CardError, CountChip, DashCard, IconSquare, LoadingLabel, Skeleton, ViewAllLink } from "./ui"

const VIEW_ALL = "/requiring-action"
const DESKTOP_ITEMS = 4
const MOBILE_PROPERTIES = 3

/** Messages with this home's updates open (`?property=`): the conversation starts there. */
export function messageClientHref(propertyId: string): string {
  return `/messages?property=${encodeURIComponent(propertyId)}`
}

function AllClear() {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-note px-4 py-4">
      <CheckCircle2 className="h-5 w-5 flex-none text-success-ink" aria-hidden="true" />
      <div>
        <p className="text-sm font-bold text-ink">No homes need attention</p>
        <p className="text-[13px] text-ink-muted">Every system is within its expected lifespan.</p>
      </div>
    </div>
  )
}

export function NeedsAttentionCard({ className = "" }: { className?: string }) {
  const request = useRequiringAction()
  const items = attentionItems(request.data)
  const shown = items.slice(0, DESKTOP_ITEMS)

  return (
    <DashCard aria-labelledby="attention-title" className={className}>
      <div className="flex items-center gap-3">
        <IconSquare tone="red"><AlertCircle className="h-[18px] w-[18px]" /></IconSquare>
        <h2 id="attention-title" className="text-[17px] font-extrabold leading-6 text-ink">Needs attention</h2>
        {request.data && <CountChip count={items.length} noun={items.length === 1 ? "system" : "systems"} />}
        <span className="ml-auto"><ViewAllLink href={VIEW_ALL} describedBy="attention-title" /></span>
      </div>

      {request.isLoading ? (
        <div aria-busy="true" className="mt-4 divide-y divide-surface-border">
          <LoadingLabel>homes that need attention</LoadingLabel>
          {Array.from({ length: DESKTOP_ITEMS }).map((_, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-4 py-4">
              <div className="space-y-1.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-3/5" /></div>
              <div className="space-y-1.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-2/5" /></div>
              <Skeleton className="h-9 w-32 rounded-[12px]" />
            </div>
          ))}
        </div>
      ) : request.error ? (
        <CardError onRetry={() => { void request.refresh() }} className="mt-4" />
      ) : items.length === 0 ? (
        <div className="mt-4"><AllClear /></div>
      ) : (
        <div role="table" aria-label="Homes that need attention" className="mt-3">
          <div role="rowgroup" className="sr-only">
            <div role="row">
              <span role="columnheader">Property</span>
              <span role="columnheader">Issue</span>
              <span role="columnheader">Action</span>
            </div>
          </div>
          <div role="rowgroup" className="divide-y divide-surface-border">
            {shown.map(({ property, system, issue, critical }) => {
              const address = property.address || property.property_name
              return (
                <div
                  role="row"
                  key={system.system_id}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-4 py-4"
                >
                  <div role="cell" className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink" title={address}>{address}</p>
                    <p className="truncate text-[13px] text-ink-muted" title={`${property.client_name} · ${property.location}`}>
                      {[property.client_name, property.location].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div role="cell" className="min-w-0">
                    <p className="line-clamp-2 text-sm font-semibold text-ink-body" title={issue}>{issue}</p>
                    {system.timeframe && (
                      <p className={`truncate text-[12px] font-bold ${critical ? "text-danger-ink" : "text-chip-amber-ink"}`}>{system.timeframe}</p>
                    )}
                  </div>
                  <div role="cell">
                    <ButtonLink href={messageClientHref(property.property_id)} className="h-9">
                      Message client<span className="sr-only"> about {address}</span>
                    </ButtonLink>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </DashCard>
  )
}

export function NeedsAttentionCardMobile() {
  const request = useRequiringAction()
  const properties = attentionProperties(request.data)

  return (
    <section aria-labelledby="attention-title-mobile" className="rounded-[20px] border border-surface-border bg-surface p-4 text-ink">
      <div className="flex items-center justify-between gap-3">
        <h2 id="attention-title-mobile" className="text-[16px] font-extrabold leading-6">Needs attention</h2>
        <ViewAllLink href={VIEW_ALL} label={request.data ? `View all ${properties.length}` : "View all"} describedBy="attention-title-mobile" />
      </div>
      {request.isLoading ? (
        <div aria-busy="true" className="mt-2 divide-y divide-surface-border">
          <LoadingLabel>homes that need attention</LoadingLabel>
          {Array.from({ length: MOBILE_PROPERTIES }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 py-3">
              <div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-3/5" /></div>
              <Skeleton className="h-10 w-24 rounded-[12px]" />
            </div>
          ))}
        </div>
      ) : request.error ? (
        <CardError onRetry={() => { void request.refresh() }} className="mt-3" />
      ) : properties.length === 0 ? (
        <div className="mt-3"><AllClear /></div>
      ) : (
        <ul className="mt-1 divide-y divide-surface-border">
          {properties.slice(0, MOBILE_PROPERTIES).map(({ property, systemCount, critical }) => {
            const address = property.address || property.property_name
            return (
              <li key={property.property_id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-bold text-ink">{address}</p>
                  <p className="truncate text-[12px] text-ink-muted">
                    {property.client_name ? `${property.client_name} · ` : ""}
                    <span className={critical ? "font-bold text-danger-ink" : ""}>{systemsOverdueLabel(systemCount)}</span>
                  </p>
                </div>
                <ButtonLink href={messageClientHref(property.property_id)} className="h-10 min-w-11">
                  Message<span className="sr-only"> {property.client_name || "client"} about {address}</span>
                </ButtonLink>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
