"use client";
import { useEffect, useRef, type ReactNode } from "react";
import type { Chip as ChipData } from "@/lib/dashboard-view";
export function Chip({ tone, label }: ChipData) {
  return <span className={`property-chip property-chip-${tone}`}>
    {label}
  </span>;
}
export function PanelError({ label, retry }: {
  label: string;
  retry: () => void;
}) {
  return <div role="alert" className="rounded-xl bg-chip-red p-3 text-sm text-chip-red-ink">
    {label}
    .
    <button className="min-h-11 underline" onClick={retry}>Retry</button>
  </div>;
}
export function SkeletonRows({ detail = false, count }: {
  detail?: boolean;
  count?: number;
}) {
  return <div role="status" aria-label={detail ? "Loading property detail" : "Loading clients"} className="p-4 space-y-4 animate-pulse">
    {Array.from({ length: count ?? (detail ? 4 : 6) }, (_, i) => <div key={i} className={`rounded-xl bg-note ${detail && i > 1 ? "h-36" : "h-14"}`} />)}
  </div>;
}
export function Sheet({ title, close, children }: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = ref.current; el?.showModal(); return () => el?.close(); }, []);
  return <dialog
    ref={ref}
    className="property-sheet"
    aria-label={title}
    onCancel={close}
    onClick={e => {
      if (e.target === e.currentTarget)
        close();
    }}>
    <div className="p-5">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h3 className="font-bold">
          {title}
        </h3>
        <button aria-label="Close" className="min-h-11 min-w-11 rounded-full hover:bg-control-hover" onClick={close}>×</button>
      </div>
      {children}
    </div>
  </dialog>;
}
