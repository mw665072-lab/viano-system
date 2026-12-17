"use client";
import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { systemsAPI, type SystemResponse } from "@/lib/api";
import { SystemsList } from "./systems-list";
import { AddManualSystemModal } from "./add-manual-system-modal";
import { SetAgeModal } from "./set-age-modal";
import { EditSystemModal } from "./edit-system-modal";
import "../workspace.css";

export function SystemsModal({ property, onClose, onChanged, readOnly = false }: { property: { id: string; client?: string; address: string }; onClose: () => void; onChanged?: () => void; readOnly?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), titleId = useId();
  const [result, setResult] = useState<{ data?: SystemResponse[]; error?: boolean }>({});
  const [revision, setRevision] = useState(0), [add, setAdd] = useState(false), [edit, setEdit] = useState<SystemResponse | null>(null);
  const [ageSystem, setAgeSystem] = useState<SystemResponse | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    const dialog = ref.current, opener = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    const original = window.location.href;
    if (!window.history.state?.systemsModal) window.history.pushState({ ...window.history.state, systemsModal: true }, "", original);
    const back = () => closeRef.current();
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      dialog?.close(); opener?.focus();

    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    systemsAPI.getSystems(property.id, controller.signal).then(data => { if (!controller.signal.aborted) setResult({ data }); }, () => { if (!controller.signal.aborted) setResult({ error: true }); });
    return () => controller.abort();
  }, [property.id, revision]);
  const dismiss = () => { if (window.history.state?.systemsModal) window.history.back(); else onClose(); };
  const refresh = () => { setAdd(false); setEdit(null); setAgeSystem(null); setResult({}); setRevision(v => v + 1); onChanged?.(); };
  return <dialog ref={ref} className="systems-modal" aria-labelledby={titleId} aria-modal="true" onCancel={e => { e.preventDefault(); if (add) setAdd(false); else if (edit) setEdit(null); else if (ageSystem) setAgeSystem(null); else dismiss(); }} onClick={e => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if(e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dismiss(); } }}>
    <div className="systems-handle" aria-hidden />
    <header><div className="min-w-0"><h2 id={titleId} className="text-xl font-extrabold">Home systems</h2><p className="truncate text-sm text-ink-muted" title={property.address}>{[property.client, property.address].filter(Boolean).join(" · ")}</p></div><button className="min-h-11 min-w-11 rounded-full flex items-center justify-center hover:bg-control-hover" aria-label="Close" onClick={dismiss}><X size={20} /></button></header>
    <div className="systems-modal-body">
      {result.error ? <div role="alert" className="p-4 text-chip-red-ink">Couldn&apos;t load systems. <button className="property-link" onClick={() => { setResult({}); setRevision(v => v + 1); }}>Retry</button></div> : !result.data ? <div role="status" aria-label="Loading systems">{Array.from({length:4},(_,i) => <div key={i} className="h-24 my-4 rounded-xl bg-note animate-pulse" />)}</div> : result.data.length ? <SystemsList systems={result.data} onSetAge={readOnly ? undefined : setAgeSystem} onEdit={readOnly ? undefined : setEdit} /> : <p className="p-4 text-sm text-ink-muted">No systems recorded yet.</p>}
    </div>
    <footer>{!readOnly && <button className="property-secondary" onClick={() => setAdd(true)}>+ Add system</button>}<button className="property-primary" onClick={dismiss}>Done</button></footer>
    {add && <AddManualSystemModal propertyId={property.id} onClose={() => setAdd(false)} onSuccess={refresh} />}
    {ageSystem && <SetAgeModal propertyId={property.id} system={ageSystem} onClose={() => setAgeSystem(null)} onSuccess={refresh} />}
    {edit && <EditSystemModal propertyId={property.id} system={edit} onClose={() => setEdit(null)} onSuccess={refresh} />}
  </dialog>;
}
