"use client";
import { Pencil, MoreHorizontal } from "lucide-react";
import type { SystemResponse } from "@/lib/api";
import { getSystemTone, systemMetadata, sortedSystems, systemLabels, systemName, type SystemTone } from "@/lib/home-systems";
import { getInspectionBadge } from "@/lib/system-status";
import { SystemIcon } from "./system-icon";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import "./systems.css";

export function SystemsList({ systems, onEdit, onSetAge, actions, compact = false }: { systems: SystemResponse[]; onEdit?: (system: SystemResponse) => void; onSetAge?: (system: SystemResponse) => void; actions?: (system: SystemResponse) => { label: string; onSelect: () => void; destructive?: boolean }[]; compact?: boolean }) {
  return <div className="home-systems">
    {!compact && <div className="systems-summary">
      <div className="systems-counts">{(["red", "amber", "green", "gray"] as SystemTone[]).map(tone => {
        const count = systems.filter(s => getSystemTone(s) === tone).length;
        return count > 0 && <span className={`system-status system-tone-${tone}`} key={tone}>{count} {systemLabels[tone].toLowerCase()}</span>;
      })}</div>
      <p className="systems-order">{systems.length} systems · most urgent first</p>
    </div>}
    <div className="systems-list">{sortedSystems(systems).slice(0, compact ? 3 : undefined).map(s => {
      const name = systemName(s), tone = getSystemTone(s);
      const menuActions = actions?.(s) ?? [];
      const inspection = getInspectionBadge(s);
      const unknownAge = s.age_unknown || s.current_age == null || tone === "gray";
      const fill = s.current_age != null && s.lifespan_max > 0 ? Math.max(0, Math.min(s.current_age / s.lifespan_max, 1)) : null;
      return <article className={`systems-row ${compact ? "systems-compact" : ""} ${unknownAge ? "systems-age-unknown" : ""}`} key={s.system_id}>
        <div className="systems-row-main">
          <SystemIcon system={s} />
          <div className="systems-description">
            <h4 title={name}>{name}</h4>
            <p>{systemMetadata(s)}</p>
            {!compact && inspection && !["Inspection unknown", "Inspection: Satisfactory", "Not assessed at inspection"].includes(inspection.label) && <p className="mt-2 text-chip-amber-ink">{inspection.label}</p>}
          </div>
          <div className="systems-lifecycle">
            <div className="system-status-group">
            <span className={`system-status system-tone-${tone}`}>{systemLabels[tone]}</span>
            </div>
            {unknownAge ? (onSetAge && <button className="system-set-age" onClick={() => onSetAge(s)} aria-label={`Set age for ${name}`}>Set age</button>) : <div className={`system-life system-tone-${tone}`} aria-label={fill == null ? "Lifespan unavailable" : `${Math.round(fill * 100)}% of typical lifespan`}><span style={{ width: `${fill == null ? 100 : fill * 100}%` }} /></div>}
          </div>
          {!compact && <>
            {onEdit && <button className="system-edit" aria-label={`Edit ${name}`} onClick={() => onEdit(s)}><Pencil size={16} aria-hidden /></button>}
            {menuActions.length > 0 && <DropdownMenu><DropdownMenuTrigger asChild><button className="system-edit system-more" aria-label={`More actions for ${name}`}><MoreHorizontal size={18} aria-hidden /></button></DropdownMenuTrigger><DropdownMenuContent align="end">{menuActions.map(action => <DropdownMenuItem key={action.label} onSelect={action.onSelect} variant={action.destructive ? "destructive" : "default"}>{action.label}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}
          </>}
        </div>
      </article>;
    })}</div>
  </div>;
}

