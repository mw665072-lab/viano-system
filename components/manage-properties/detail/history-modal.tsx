"use client"

import { useState, useEffect } from "react"
import { X, Clock, ArrowRight, History, Loader2, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { systemsAPI, SystemResponse, ReplacementEventResponse } from "@/lib/api"

interface HistoryModalProps {
    propertyId: string
    system: SystemResponse
    onClose: () => void
    onUndoSuccess?: (deletedAlertCount: number) => void
}

export function HistoryModal({ propertyId, system, onClose, onUndoSuccess }: HistoryModalProps) {
    const [history, setHistory] = useState<ReplacementEventResponse[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [undoingEventId, setUndoingEventId] = useState<string | null>(null)

    const fetchHistory = async () => {
        setIsLoading(true)
        setError(null)
        try {
            const data = await systemsAPI.getReplacementHistory(propertyId, system.system_id)
            setHistory(data)
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load history")
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        fetchHistory()
    }, [propertyId, system.system_id])

    const handleUndo = async (eventId: string) => {
        setUndoingEventId(eventId)
        try {
            const data = await systemsAPI.undoReset(propertyId, system.system_id, { event_id: eventId })
            if (onUndoSuccess) {
                onUndoSuccess(data.deleted_alert_count)
            }
            // Refresh history after undo
            await fetchHistory()
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to undo reset")
        } finally {
            setUndoingEventId(null)
        }
    }

    const formattedSystemType = system.system_type
        .split('_')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')

    const formatDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        })
    }

    const formatEventType = (type: string) => {
        return type
            .split('_')
            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ')
    }

    // When only the month (or year) of the replacement is known, don't show a made-up day.
    const formatReplacementDate = (event: ReplacementEventResponse) => {
        const date = new Date(event.replacement_date)
        if (event.anchor_precision === 'month') {
            return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
        }
        if (event.anchor_precision === 'year') {
            return String(date.getFullYear())
        }
        return formatDate(event.replacement_date)
    }

    const SOURCE_LABELS: Record<string, string> = {
        permit_auto: 'From a permit (automatic)',
        realtor_confirmed: 'Confirmed by you (permit check)',
        manual: 'Entered manually',
    }

    return (
        <div className="fixed inset-0 bg-foreground/50 flex items-center justify-center z-50 p-4">
            <div className="bg-surface dark:border rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
                {/* Header */}
                <div className="p-6 border-b border-surface-border flex items-center justify-between sticky top-0 bg-surface rounded-t-2xl">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-amber-500 to-orange-500 rounded-xl flex items-center justify-center shadow-md shadow-amber-100">
                            <History className="w-5 h-5 text-primary-foreground" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-ink ">Replacement History</h2>
                            <p className="text-xs text-ink-muted font-medium">
                                {formattedSystemType}{system.brand ? ` — ${system.brand}` : ''}
                            </p>
                        </div>
                    </div>
                    <button aria-label="Close" onClick={onClose}
                        className="text-ink-muted hover:text-ink-body transition-colors"
                    >
                        <X className="h-6 w-6" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6">
                    {isLoading ? (
                        <div className="space-y-4">
                            {[...Array(4)].map((_, i) => (
                                <div key={i} className="relative pl-6">
                                    {/* Timeline dot */}
                                    <Skeleton className="absolute left-0 top-1 w-6 h-6 rounded-full" />
                                    {/* Event card */}
                                    <div className="bg-note rounded-xl border border-surface-border p-4 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <Skeleton className="h-5 w-20 rounded-lg" />
                                            <Skeleton className="h-3 w-16" />
                                        </div>
                                        <Skeleton className="h-4 w-32" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : error ? (
                        <div className="bg-chip-red border border-chip-red-ink rounded-xl p-4 text-sm text-chip-red-ink">
                            {error}
                        </div>
                    ) : history.length === 0 ? (
                        <div className="text-center py-12">
                            <div className="w-16 h-16 bg-note rounded-full flex items-center justify-center mx-auto mb-4">
                                <Clock className="w-8 h-8 text-ink-muted " />
                            </div>
                            <h3 className="text-sm font-semibold text-ink mb-1">No replacement history</h3>
                            <p className="text-xs text-ink-muted">This system has not been replaced yet.</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {history.map((event, index) => (
                                <div
                                    key={event.event_id}
                                    className="relative pl-6 pb-4 last:pb-0"
                                >
                                    {/* Timeline line */}
                                    {index < history.length - 1 && (
                                        <div className="absolute left-[11px] top-6 bottom-0 w-0.5 bg-note " />
                                    )}

                                    {/* Timeline dot */}
                                    <div className="absolute left-0 top-1 w-6 h-6 bg-primary/15 border-2 border-primary/40 rounded-full flex items-center justify-center">
                                        <div className="w-2 h-2 bg-primary rounded-full" />
                                    </div>

                                    {/* Event card */}
                                    <div className={`bg-note rounded-xl border border-surface-border p-4 ${event.undone_at ? 'opacity-50' : ''}`}>
                                        <div className="flex items-center justify-between mb-2">
                                            <div className="flex items-center gap-2">
                                                <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${event.undone_at ? 'bg-note text-ink-muted' : 'bg-primary/15 text-primary-strong'}`}>
                                                    {event.undone_at ? 'Undone' : formatEventType(event.event_type)}
                                                </span>
                                                {event.undone_at && (
                                                    <span className="text-[10px] text-ink-muted ">
                                                        {formatDate(event.undone_at)}
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-[10px] text-ink-muted font-medium">
                                                {formatReplacementDate(event)}
                                            </span>
                                        </div>

                                        {event.source && SOURCE_LABELS[event.source] && (
                                            <p className="mb-2 text-[11px] font-medium text-ink-muted">
                                                {SOURCE_LABELS[event.source]}
                                            </p>
                                        )}

                                        <div className="flex items-center gap-2 mb-2">
                                            <span className={`text-sm font-semibold ${event.undone_at ? 'text-ink-muted line-through' : 'text-ink-body '}`}>
                                                {event.previous_age_at_inspection} yrs
                                            </span>
                                            <ArrowRight className="w-3.5 h-3.5 text-ink-muted " />
                                            <span className={`text-sm font-bold ${event.undone_at ? 'text-ink-muted line-through' : 'text-chip-green-ink '}`}>
                                                {event.new_age_at_inspection} yrs
                                            </span>
                                        </div>

                                        {event.notes && (
                                            <p className={`text-xs italic border-t border-control-border pt-2 mt-2 ${event.undone_at ? 'text-ink-muted line-through' : 'text-ink-muted'}`}>
                                                &ldquo;{event.notes}&rdquo;
                                            </p>
                                        )}

                                        {/* Undo button */}
                                        {!event.undone_at && (
                                            <div className="mt-3 pt-2 border-t border-control-border">
                                                <button
                                                    onClick={() => handleUndo(event.event_id)}
                                                    disabled={undoingEventId === event.event_id}
                                                    className="flex items-center gap-1.5 text-[10px] font-bold text-primary-strong hover:text-chip-amber-ink transition-colors px-2 py-1 rounded-lg hover:bg-primary/10 disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    {undoingEventId === event.event_id ? (
                                                        <>
                                                            <Loader2 className="w-3 h-3 animate-spin" />
                                                            Undoing...
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Undo2 className="w-3 h-3" />
                                                            Undo Reset
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-6 border-t border-surface-border sticky bottom-0 bg-surface rounded-b-2xl">
                    <Button
                        variant="outline"
                        onClick={onClose}
                        className="w-full rounded-xl h-11 text-sm font-semibold"
                    >
                        Close
                    </Button>
                </div>
            </div>
        </div>
    )
}
