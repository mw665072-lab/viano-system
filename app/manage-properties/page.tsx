"use client";
import { useCapabilities } from "@/components/billing/capabilities";
import React, { useEffect, useState, useCallback, Suspense } from 'react'
import { useRouter, useSearchParams, useParams, usePathname } from 'next/navigation';
import { PropertiesWorkspace } from '@/components/manage-properties/workspace';

import { getBrokerContext } from '@/lib/brokerages';
import { fetchUserProcesses, fetchUserProperties } from '@/lib/dashboard-data';
import { PropertyDetailPanel } from '@/components/manage-properties/detail';
import { AlertCircle, Loader2, X, Upload, FileText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { propertyAPI, processAPI, documentAPI, PropertyResponse, ProcessSummaryResponse, MessageResponse, CMAResponse, getCurrentUserId } from '@/lib/api';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle } from 'docx';
import { PropertiesSkeleton } from "@/components/skeletons/pages"
import { NotFoundPage } from '@/components/status-pages/not-found-page';



// Display status for UI - shows raw backend status strings
type DisplayStatus = string;

interface Property {
    id: string
    name: string
    location: string
    image?: string
    type?: string
    closingDate?: string
    status: DisplayStatus
    detailedStatus: string // Raw status from API
    statusColor: string
    statusMessage: string // User-friendly message
    clientName?: string
    processId?: string
    progress: number
    documentsSubmitted: number // Actual document count from API
    createdAt?: string // Added
    city?: string
    state?: string
    zipCode?: string
    negotiatedWins?: string
    isDraft?: boolean
    isTransferred?: boolean // Registration handed to another agent
    brokerageStatus?: 'stored' | 'broker_hold';
    transferredAt?: string | null
}

interface PropertyDetail {
    id: string
    name: string
    address: string
    location: string
    type: string
    client: string
    closingDays: number
    status: DisplayStatus
    documentsSubmitted: number
    documentsTotal: number
    aiAnalysisProgress: number
    totalIssues: number
    criticalIssues: number
    statusMessage?: string
    processId?: string
    createdAt?: string // Added
    city?: string
    state?: string
    zipCode?: string
    isDraft?: boolean
    isTransferred?: boolean
    brokerageStatus?: 'stored' | 'broker_hold';
    transferredAt?: string | null
}

// Status configuration with colors and messages
// displayStatus is the raw backend status shown to users
const STATUS_CONFIG: Record<string, { displayStatus: DisplayStatus; color: string; message: string; progress: number }> = {
    pending: { displayStatus: "Pending", color: "bg-note text-ink-body", message: "Preparing to start...", progress: 0 },
    started: { displayStatus: "Started", color: "bg-blue-100 text-blue-700", message: "Process started", progress: 5 },
    downloading: { displayStatus: "Downloading", color: "bg-blue-100 text-blue-700", message: "Downloading documents...", progress: 10 },
    generating_messages: { displayStatus: "Generating Messages", color: "bg-purple-100 text-purple-700", message: "Analyzing documents...", progress: 50 },
    storing_messages: { displayStatus: "Storing Messages", color: "bg-blue-100 text-blue-700", message: "Saving messages...", progress: 90 },
    completed: { displayStatus: "Completed", color: "bg-emerald-100 text-emerald-700", message: "Process completed!", progress: 100 },
    failed: { displayStatus: "Failed", color: "bg-chip-red text-chip-red-ink", message: "Process failed", progress: 0 },
    insufficient_credits: { displayStatus: "Insufficient Credits", color: "bg-amber-100 text-amber-700", message: "AI credits exhausted", progress: 50 },
    paused: { displayStatus: "Paused", color: "bg-blue-100 text-blue-700", message: "Process paused", progress: 50 },
    in_progress: { displayStatus: "In Progress", color: "bg-blue-100 text-blue-700", message: "Processing documents...", progress: 30 },
    processing: { displayStatus: "Processing", color: "bg-blue-100 text-blue-700", message: "Processing documents...", progress: 30 },
    error: { displayStatus: "Error", color: "bg-chip-red text-chip-red-ink", message: "Analysis error", progress: 0 },
    draft: { displayStatus: "Draft", color: "bg-amber-100 text-amber-700", message: "Waiting for confirmation", progress: 0 },
};

// Helper function to get status config
function getStatusConfig(processStatus: string | undefined) {
    if (!processStatus) {
        return STATUS_CONFIG.pending;
    }
    const status = processStatus.toLowerCase();
    return STATUS_CONFIG[status] || STATUS_CONFIG.pending;
}




const Page = () => {
    const { capabilities, revision: accessRevision } = useCapabilities();
    const canValue = capabilities.property_valuation?.allowed === true;
    const router = useRouter();
    const searchParams = useSearchParams();
    const [properties, setProperties] = useState<Property[]>([]);
    const routeParams = useParams<{ id?: string }>();
    const pathname = usePathname();
    const basePath = pathname.startsWith('/manage-properties') ? '/manage-properties' : '/properties';
    const urlId = routeParams.id ?? searchParams.get('id') ?? searchParams.get('property');
    // The URL updates in a transition, after the deleted property has already left the list. Until it
    // catches up, its old ID means "nothing selected", not "property not found".
    const [deletedId, setDeletedId] = useState<string | null>(null);
    const selectedId = urlId === deletedId ? null : urlId;
    const isLeavingDeleted = deletedId !== null && routeParams.id === deletedId;
    const selectedProperty = properties.find(p => p.id === selectedId) ?? null;
    const closePropertyParam = () => {
        const params = new URLSearchParams(searchParams.toString());
        params.delete('id'); params.delete('property');
        const query = params.toString();
        const href = query ? `${basePath}?${query}` : basePath;
        // Replace, so Back doesn't return to the closed property. On the list page only the query changes.
        if (routeParams.id) router.replace(href, { scroll: false });
        else window.history.replaceState(null, '', href);
    };
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Stored CMA valuations for all active properties, fetched once via the batch endpoint
    // (no per-property loop). Keyed by property_id; a missing entry means "valuation pending".
    const [cmaMap, setCmaMap] = useState<Map<string, CMAResponse>>(new Map());
    const [cmaRevision, setCmaRevision] = useState(-1);
    const [cmaError, setCmaError] = useState(false);
    const [cmaAttempt, setCmaAttempt] = useState(0);
    const [cmaSettledAttempt, setCmaSettledAttempt] = useState(-1);
    const isCmaLoading = canValue && (cmaRevision !== accessRevision || cmaSettledAttempt !== cmaAttempt);
    const [isDownloading, setIsDownloading] = useState(false);
    const [downloadError, setDownloadError] = useState<string | null>(null);

    // Edit modal state
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isSavingEdit, setIsSavingEdit] = useState(false);
    const [editFourPointFile, setEditFourPointFile] = useState<File | null>(null);
    const [editHomeInspectionFile, setEditHomeInspectionFile] = useState<File | null>(null);


    // Delete confirmation modal state
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [propertyToDelete, setPropertyToDelete] = useState<string | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    // Toast notification state
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    // Show toast helper
    const showToast = (message: string, type: 'success' | 'error') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3000);
    };

    // Fetch properties and their process statuses from API
    // `join`: the initial load joins a request already in flight (StrictMode's second effect run)
    // instead of sending another; refreshes after a change always ask the server.
    const fetchPropertiesWithStatus = useCallback(async (join = false) => {
        try {
            const userId = getCurrentUserId();
            if (!userId) {
                setError('Please login to view your properties');
                setIsLoading(false);
                return;
            }

            setError(null);
            // Fetch properties
            const processesRequest = join ? fetchUserProcesses() : processAPI.getUserProcesses();
            processesRequest.catch(() => {});
            const membership = await getBrokerContext().catch(() => null);
            const includeLocked = membership?.role === 'agent';
            const apiProperties = await (join ? fetchUserProperties(includeLocked) : propertyAPI.getUserProperties(includeLocked));

            // Fetch all processes for the user to get status info
            let processes: ProcessSummaryResponse[] = [];
            try {
                processes = await processesRequest;
            } catch (err) {
                console.log('Could not fetch processes, using default status');
            }

            // Create a map of property_id to process info (most recent process)
            const processMap = new Map();
            processes.forEach(proc => {
                const existing = processMap.get(proc.property_id);
                if (!existing || (proc.process_start && existing.process_start && new Date(proc.process_start) > new Date(existing.process_start))) {
                    processMap.set(proc.property_id, proc);
                }
            });

            // Transform API response to component format with dynamic status
            // Document count is inferred from process status to avoid N+1 API calls
            const transformedProperties: Property[] = apiProperties.map((prop: PropertyResponse) => {
                const process = processMap.get(prop.property_id);
                const statusConfig = getStatusConfig(process?.status);
                const progress = process?.progress ?? statusConfig.progress;

                // Handle draft properties
                const isDraft = prop.is_draft === true;
                let propStatus = statusConfig.displayStatus;
                let propDetailedStatus = process?.status || "pending";
                let propStatusColor = statusConfig.color;
                let propStatusMessage = statusConfig.message;
                let propProgress = progress;

                if (isDraft) {
                    propStatus = "Draft";
                    propDetailedStatus = "draft";
                    propStatusColor = "bg-amber-100 text-amber-700";
                    propStatusMessage = "Waiting for confirmation";
                    propProgress = 0;
                }

                return {
                    id: prop.property_id,
                    name: prop.address || prop.property_name,
                    location: prop.location,
                    image: undefined,
                    type: undefined,
                    closingDate: undefined,
                    createdAt: prop.created_at,
                    status: propStatus,
                    detailedStatus: propDetailedStatus,
                    statusColor: propStatusColor,
                    statusMessage: propStatusMessage,
                    clientName: prop.client_name,
                    processId: process?.process_id,
                    progress: propProgress,
                    documentsSubmitted: 0,
                    city: prop.city ?? undefined,
                    state: prop.state ?? undefined,
                    zipCode: prop.zip_code ?? undefined,
                    negotiatedWins: prop.negotiated_wins ?? undefined,
                    isDraft: isDraft,
                    brokerageStatus: includeLocked && (prop.status === 'stored' || prop.status === 'broker_hold') ? prop.status : undefined,
                    isTransferred: prop.status === 'transferred',
                    transferredAt: prop.transferred_at ?? null,
                };
            });

            setProperties(transformedProperties);
        } catch (err) {
            console.error('Error fetching properties:', err);
            setError(err instanceof Error ? err.message : 'Failed to load properties');
        }
    }, []);

    // Merge a freshly-refreshed valuation back into the map so the detail card stays current
    // without re-running the batch call.
    const handleCmaRefreshed = useCallback((cma: CMAResponse) => {
        setCmaMap(prev => {
            const next = new Map(prev);
            next.set(cma.property_id, cma);
            return next;
        });
    }, []);

    // Initial load
    useEffect(() => {
        const loadData = async () => {
            setIsLoading(true);
            setError(null);
            await fetchPropertiesWithStatus(true);
            setIsLoading(false);
        };
        loadData();

    }, [fetchPropertiesWithStatus]);

    useEffect(() => {
        let live = true;
        if (canValue) propertyAPI.getCMABatch().then(values => {
            if (live) { setCmaMap(new Map(values.map(value => [value.property_id, value]))); setCmaError(false); }
        }).catch(() => { if (live) setCmaError(true); })
            .finally(() => { if (live) { setCmaRevision(accessRevision); setCmaSettledAttempt(cmaAttempt); } });
        return () => { live = false; };
    }, [canValue, accessRevision, cmaAttempt]);

    // Use ref to track if there are active processes (avoids stale closure)
    const hasActiveProcessRef = React.useRef(false);

    // All statuses that indicate an active/in-progress process (not completed or failed)
    const ACTIVE_STATUSES = ['pending', 'started', 'downloading', 'generating_messages', 'storing_messages', 'in_progress', 'processing'];

    // Update the ref whenever properties change
    useEffect(() => {
        const hasActive = properties.some(p =>
            p.detailedStatus && ACTIVE_STATUSES.includes(p.detailedStatus)
        );
        hasActiveProcessRef.current = hasActive;
        console.log('Active process check:', hasActive, 'statuses:', properties.map(p => p.detailedStatus));
    }, [properties]);

    // Always running polling - checks ref for active processes
    useEffect(() => {
        const pollInterval = setInterval(async () => {
            // Check ref (not stale closure) for active processes
            if (hasActiveProcessRef.current) {
                console.log('Polling: Active process detected, fetching fresh data...');
                await fetchPropertiesWithStatus();
            }
        }, 30000); // 30 seconds - only polls when there are active processes

        return () => clearInterval(pollInterval);
    }, [fetchPropertiesWithStatus]);

    // Download AI-generated report for a property
    const handleDownload = useCallback(async (propertyId: string, processId?: string) => {
        const userId = getCurrentUserId();
        if (!userId) {
            setDownloadError('Please login to download reports');
            return;
        }

        setIsDownloading(true);
        setDownloadError(null);

        try {
            // Find the property to get process info
            const property = properties.find(p => p.id === propertyId);
            const propProcessId = processId || property?.processId;

            if (!propProcessId) {
                alert('No processing has been completed for this property yet. Please wait for the AI analysis to complete.');
                setIsDownloading(false);
                return;
            }

            // Check if process is completed
            if (property?.detailedStatus !== 'completed') {
                alert(`Processing is still ${property?.statusMessage || 'in progress'}. Please wait for the AI analysis to complete before downloading.`);
                setIsDownloading(false);
                return;
            }

            // Fetch generated messages
            let messages: MessageResponse[] = [];
            try {
                messages = await processAPI.getMessages(propProcessId);
            } catch (err) {
                console.log('Could not fetch messages:', err);
            }

            // Check if we have any results to download
            if (messages.length === 0) {
                alert('No AI analysis results available yet. The processing may still be in progress.');
                setIsDownloading(false);
                return;
            }

            // 1. Sort messages by scheduled_for date
            const sortedMessages = [...messages].sort((a, b) => {
                const dateA = a.scheduled_for ? new Date(a.scheduled_for).getTime() : 0;
                const dateB = b.scheduled_for ? new Date(b.scheduled_for).getTime() : 0;
                return dateA - dateB;
            });

            // 2. Group messages by year
            const messagesByYear: Record<string, MessageResponse[]> = {};
            sortedMessages.forEach(msg => {
                const year = msg.scheduled_for ? new Date(msg.scheduled_for).getFullYear().toString() : 'Scheduled';
                if (!messagesByYear[year]) messagesByYear[year] = [];
                messagesByYear[year].push(msg);
            });

            const years = Object.keys(messagesByYear).sort();
            const startYear = years.length > 0 ? years[0] : new Date().getFullYear().toString();
            const endYear = years.length > 0 ? years[years.length - 1] : new Date().getFullYear().toString();

            // 3. Create DOCX structure
            const docSections: any[] = [];

            // Header Section
            docSections.push(
                new Paragraph({
                    text: "Realtor Alert",
                    heading: HeadingLevel.HEADING_1,
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 400 },
                }),
                new Paragraph({
                    children: [
                        new TextRun({ text: "Client Name: ", bold: true }),
                        new TextRun(property?.clientName || "N/A"),
                    ],
                }),
                new Paragraph({
                    children: [
                        new TextRun({ text: "Plan Duration: ", bold: true }),
                        new TextRun(`${startYear} – ${endYear}`),
                    ],
                    spacing: { after: 600 },
                })
            );

            // Yearly Sections
            years.forEach(year => {
                docSections.push(
                    new Paragraph({
                        text: `${year} Scheduled Touchpoints`,
                        heading: HeadingLevel.HEADING_2,
                        spacing: { before: 400, after: 300 },
                    })
                );

                // Touchpoint Items
                messagesByYear[year].forEach(msg => {
                    // Resolve priority from realtor_alert.priority (string) first
                    let priorityValue: number | null = null;
                    const alertPriority = msg.realtor_alert?.priority;
                    if (alertPriority && typeof alertPriority === 'string') {
                        const p = alertPriority.toLowerCase();
                        priorityValue = p === 'critical' ? 1 : p === 'high' ? 2 : p === 'medium' ? 3 : 4;
                    } else if (msg.priority_level != null) {
                        priorityValue = msg.priority_level;
                    }
                    priorityValue = priorityValue || 3;
                    const priority = (priorityValue === 1 || priorityValue === 2) ? "High" :
                        priorityValue === 3 ? "Medium" : "Low";

                    const dateStr = msg.scheduled_for
                        ? new Date(msg.scheduled_for).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
                        : "N/A";

                    // Extract realtor_alert fields
                    const alertTitle = msg.realtor_alert?.title || `${priority} Maintenance Alert - ${dateStr}`;
                    const realtorContext = msg.realtor_alert?.body?.realtor_context || "AI-generated insights and recommendations for professional follow-up.";
                    const referrals = msg.realtor_alert?.body?.referrals;

                    const paragraphs: typeof docSections = [
                        new Paragraph({
                            children: [
                                new TextRun({ text: "Date: ", bold: true }),
                                new TextRun(dateStr),
                            ],
                            spacing: { before: 200 },
                        }),
                        new Paragraph({
                            children: [
                                new TextRun({ text: "Title: ", bold: true }),
                                new TextRun(alertTitle),
                            ],
                        }),
                        new Paragraph({
                            children: [
                                new TextRun({ text: "Trigger: ", bold: true }),
                                new TextRun(msg.trigger || "N/A"),
                            ],
                        }),
                        new Paragraph({
                            children: [
                                new TextRun({ text: "Priority: ", bold: true }),
                                new TextRun(priority),
                            ],
                        }),
                        new Paragraph({
                            children: [
                                new TextRun({ text: "Realtor Context: ", bold: true }),
                                new TextRun(realtorContext),
                            ],
                        }),
                        new Paragraph({
                            children: [
                                new TextRun({ text: "Client Message: ", bold: true }),
                                new TextRun(msg.message_text),
                            ],
                            spacing: { after: referrals && referrals.trim() ? 100 : 400 },
                        }),
                    ];

                    // Add referrals section if not empty
                    if (referrals && referrals.trim()) {
                        paragraphs.push(
                            new Paragraph({
                                children: [
                                    new TextRun({ text: "Referrals:", bold: true }),
                                ],
                                spacing: { before: 100 },
                            }),
                        );
                        // Split referrals by newline and add each as a separate paragraph
                        const referralLines = referrals.split('\n').filter((line: string) => line.trim());
                        referralLines.forEach((line: string) => {
                            paragraphs.push(
                                new Paragraph({
                                    children: [
                                        new TextRun({ text: line.trim() }),
                                    ],
                                    spacing: { before: 40 },
                                }),
                            );
                        });
                        // Add spacing after the last referral line
                        paragraphs.push(
                            new Paragraph({
                                text: "",
                                spacing: { after: 300 },
                            }),
                        );
                    }

                    // Add separator
                    paragraphs.push(
                        new Paragraph({
                            text: "________________________________________________________________________________",
                            spacing: { after: 200 },
                        })
                    );

                    docSections.push(...paragraphs);
                });
            });

            // Create the document
            const doc = new Document({
                sections: [{
                    properties: {},
                    children: docSections,
                }],
            });

            // Pack and download
            const blob = await Packer.toBlob(doc);
            const url = URL.createObjectURL(blob);

            // Create download link and trigger download
            const link = document.createElement('a');
            link.href = url;
            link.download = `${property?.name?.replace(/[^a-zA-Z0-9]/g, '_') || 'property'}_Realtor_Alert.docx`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Error downloading report:', err);
            setDownloadError(err instanceof Error ? err.message : 'Failed to download report');
            alert('Could not download report. Please try again later.');
        } finally {
            setIsDownloading(false);
        }
    }, [properties]);

    // Open delete confirmation modal
    const openDeleteModal = (propertyId: string) => {
        if (properties.some(property => property.id === propertyId && property.brokerageStatus)) return;
        setPropertyToDelete(propertyId);
        setIsDeleteModalOpen(true);
    };

    // Confirm and execute delete
    const confirmDelete = async () => {
        if (!propertyToDelete || properties.some(property => property.id === propertyToDelete && property.brokerageStatus)) return;

        const userId = getCurrentUserId();
        if (!userId) {
            showToast('Please login to delete properties', 'error');
            setIsDeleteModalOpen(false);
            return;
        }

        setIsDeleting(true);

        try {
            // Delete from backend API
            await propertyAPI.delete(propertyToDelete);

            // Remove from local state after successful API delete
            setDeletedId(propertyToDelete);
            setProperties(prev => prev.filter(p => p.id !== propertyToDelete));
            if (selectedId === propertyToDelete) closePropertyParam();
            showToast('Property deleted successfully!', 'success');
        } catch (err) {
            console.error('Error deleting property:', err);
            const errorMessage = err instanceof Error ? err.message : 'Unknown error';
            showToast('Failed to delete property: ' + errorMessage, 'error');
        } finally {
            setIsDeleting(false);
            setIsDeleteModalOpen(false);
            setPropertyToDelete(null);
        }
    };

    // Open restart process modal
    const handleOpenEditModal = useCallback((property: Property) => {
        if (property.brokerageStatus) return;
        setEditFourPointFile(null);
        setEditHomeInspectionFile(null);
        setIsEditModalOpen(true);
    }, [properties]);

    const handleSavePropertyEdit = useCallback(async () => {
        if (!selectedProperty || selectedProperty.brokerageStatus) return;

        const userId = getCurrentUserId();
        if (!userId) {
            setError('Please login to edit properties');
            return;
        }

        setIsSavingEdit(true);

        try {
            // Check if any documents are being uploaded
            const filesToUpload: File[] = [];
            const docTypes: ('4point' | 'home_inspection')[] = [];

            if (editFourPointFile) {
                filesToUpload.push(editFourPointFile);
                docTypes.push('4point');
            }
            if (editHomeInspectionFile) {
                filesToUpload.push(editHomeInspectionFile);
                docTypes.push('home_inspection');
            }

            if (filesToUpload.length > 0) {
                // Use the new resetAndReprocess API which handles everything in one call:
                // - Deletes all existing documents
                // - Uploads new documents
                // - Starts processing pipeline
                await propertyAPI.resetAndReprocess(selectedProperty.id, filesToUpload, docTypes);
            }

            // Refresh properties list
            await fetchPropertiesWithStatus();

            setIsEditModalOpen(false);
            setEditFourPointFile(null);
            setEditHomeInspectionFile(null);
            
            if (filesToUpload.length > 0) {
                showToast('Property updated and processing restarted!', 'success');
            } else {
                showToast('Property updated successfully!', 'success');
            }
        } catch (err) {
            console.error('Error updating property:', err);
            showToast(err instanceof Error ? err.message : 'Failed to update property. Please try again.', 'error');
        } finally {
            setIsSavingEdit(false);
        }
    }, [selectedProperty, editFourPointFile, editHomeInspectionFile, fetchPropertiesWithStatus]);

    // Generate property details for selected property
    // Note: documentsTotal is set to actual submitted count so 1/1 or 2/2 both show as complete
    const selectedDetail: PropertyDetail | null = selectedProperty ? {
        id: selectedProperty.id,
        name: selectedProperty.name,
        address: selectedProperty.name, // The user wants full address, which is property_name/name
        location: selectedProperty.location,
        type: selectedProperty.type || "",
        client: selectedProperty.clientName || "",
        closingDays: 0,
        status: selectedProperty.status,
        documentsSubmitted: selectedProperty.documentsSubmitted,
        documentsTotal: 0, // Actual documents load in the detail panel
        aiAnalysisProgress: selectedProperty.progress,
        totalIssues: 0,
        criticalIssues: 0,
        statusMessage: selectedProperty.statusMessage,
        processId: selectedProperty.processId,
        createdAt: selectedProperty.createdAt,
        city: selectedProperty.city,
        state: selectedProperty.state,
        zipCode: selectedProperty.zipCode,
        isDraft: selectedProperty.isDraft,
        isTransferred: selectedProperty.isTransferred,
        brokerageStatus: selectedProperty.brokerageStatus,
        transferredAt: selectedProperty.transferredAt,
    } : null;

    // Rendered here rather than with notFound(): Next only clears its not-found boundary when the pathname
    // changes, so on ?id= URLs the 404 would stay up after moving to another property or back to the list.
    if (selectedId && !isLoading && !error && !selectedProperty) return <NotFoundPage />;

    return (
        <div className="properties-page h-full min-h-0 bg-page text-ink font-manrope">
            <PropertiesWorkspace properties={properties} selectedId={selectedId} isLoading={isLoading || isLeavingDeleted}
                error={error} onRetry={() => { setError(null); void fetchPropertiesWithStatus(); }}
                cmaMap={canValue && cmaRevision === accessRevision ? cmaMap : new Map()}>
                {selectedProperty && selectedDetail && <PropertyDetailPanel key={`${selectedProperty.id}:${selectedProperty.processId}:${selectedProperty.detailedStatus}:${selectedProperty.brokerageStatus}`}
                    property={selectedDetail}
                    cma={canValue && cmaRevision === accessRevision ? cmaMap.get(selectedProperty.id) ?? null : null}
                    cmaLoading={isCmaLoading} cmaError={canValue && cmaError && !isCmaLoading} onRetryCma={() => setCmaAttempt(value => value + 1)} onCmaRefreshed={handleCmaRefreshed}
                    onClose={closePropertyParam} onEdit={() => handleOpenEditModal(selectedProperty)}
                    onDownload={() => handleDownload(selectedProperty.id)}
                    onDelete={() => openDeleteModal(selectedProperty.id)}
                    onContinueSetup={() => router.push(`/manage-properties/add-properties?draft=${selectedProperty.id}`)}
                    onShowToast={showToast} />}
            </PropertiesWorkspace>
            {isDownloading && <div role="status" className="fixed bottom-24 right-6 rounded-xl border border-surface-border bg-surface p-4 shadow-lg">Preparing report?</div>}
            {downloadError && <div role="alert" className="fixed bottom-24 right-6 rounded-xl bg-chip-red p-4 text-chip-red-ink">{downloadError}<button className="ml-3 min-h-11" onClick={() => setDownloadError(null)}>Dismiss</button></div>}

            {/* Edit Property Modal */}
            {isEditModalOpen && selectedProperty && (
                <div className="fixed inset-0 bg-foreground/40 flex items-center justify-center z-50 p-4">
                    <div className="bg-surface rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                        <div className="p-6 border-b border-control-border flex items-center justify-between sticky top-0 bg-surface">
                            <h2 className="text-xl font-bold text-ink">Edit Property</h2>
                            <p className="text-sm text-ink-muted">Upload new documents to update the property</p>
                            <button
                                onClick={() => setIsEditModalOpen(false)}
                                className="text-ink-muted hover:text-ink-muted transition-colors"
                            >
                                <X className="h-6 w-6" />
                            </button>
                        </div>

                        <div className="p-6 space-y-6">
                            {/* Property Info Display */}
                            <div className="bg-note p-4 rounded-lg">
                                <h3 className="font-semibold text-ink mb-2">{selectedProperty.name}</h3>
                                <p className="text-sm text-ink-muted">{selectedProperty.location}</p>
                                {selectedProperty.clientName && (
                                    <p className="text-sm text-ink-muted mt-1">Client: {selectedProperty.clientName}</p>
                                )}
                            </div>

                            {/* Document Upload Section */}
                            <div>
                                <h3 className="font-semibold text-ink mb-2">Upload Documents (Optional)</h3>
                                <p className="text-sm text-ink-muted mb-4">
                                    {(editFourPointFile ? 1 : 0) + (editHomeInspectionFile ? 1 : 0)} document(s) selected
                                </p>
                                <p className="text-xs text-amber-600 mb-4">
                                    Upload documents to restart the processing pipeline
                                </p>

                                {/* 4-Point File Upload */}
                                <div className="mb-4">
                                    <label className="block text-sm font-medium text-ink-body mb-2">
                                        4-Point Inspection Report
                                    </label>
                                    <input
                                        type="file"
                                        id="edit-fourpoint-upload"
                                        accept=".pdf"
                                        onChange={(e) => e.target.files && setEditFourPointFile(e.target.files[0])}
                                        className="hidden"
                                    />
                                    {!editFourPointFile ? (
                                        <button
                                            onClick={() => document.getElementById('edit-fourpoint-upload')?.click()}
                                            className="w-full h-[100px] rounded-lg border-2 border-dashed border-control-border hover:border-primary transition-colors flex flex-col items-center justify-center gap-2"
                                        >
                                            <Upload className="h-8 w-8 text-ink-muted" />
                                            <span className="text-sm text-ink-muted">4-Point File</span>
                                        </button>
                                    ) : (
                                        <div className="relative p-4 bg-primary/10 rounded-lg border border-primary/30">
                                            <button
                                                onClick={() => setEditFourPointFile(null)}
                                                className="absolute top-2 right-2 text-chip-red-ink hover:text-chip-red-ink"
                                            >
                                                <X className="h-5 w-5" />
                                            </button>
                                            <FileText className="h-6 w-6 text-primary mb-2" />
                                            <p className="text-sm font-medium text-ink">{editFourPointFile.name}</p>
                                        </div>
                                    )}
                                </div>

                                {/* Home Inspection File Upload */}
                                <div>
                                    <label className="block text-sm font-medium text-ink-body mb-2">
                                        Home Inspection Report
                                    </label>
                                    <input
                                        type="file"
                                        id="edit-homeinspection-upload"
                                        accept=".pdf"
                                        onChange={(e) => e.target.files && setEditHomeInspectionFile(e.target.files[0])}
                                        className="hidden"
                                    />
                                    {!editHomeInspectionFile ? (
                                        <button
                                            onClick={() => document.getElementById('edit-homeinspection-upload')?.click()}
                                            className="w-full h-[100px] rounded-lg border-2 border-dashed border-control-border hover:border-primary transition-colors flex flex-col items-center justify-center gap-2"
                                        >
                                            <Upload className="h-8 w-8 text-ink-muted" />
                                            <span className="text-sm text-ink-muted">Home Inspection</span>
                                        </button>
                                    ) : (
                                        <div className="relative p-4 bg-primary/10 rounded-lg border border-primary/30">
                                            <button
                                                onClick={() => setEditHomeInspectionFile(null)}
                                                className="absolute top-2 right-2 text-chip-red-ink hover:text-chip-red-ink"
                                            >
                                                <X className="h-5 w-5" />
                                            </button>
                                            <FileText className="h-6 w-6 text-primary mb-2" />
                                            <p className="text-sm font-medium text-ink">{editHomeInspectionFile.name}</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="p-6 border-t border-control-border flex gap-3 sticky bottom-0 bg-surface">
                            <Button
                                variant="outline"
                                onClick={() => setIsEditModalOpen(false)}
                                className="flex-1"
                                disabled={isSavingEdit}
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handleSavePropertyEdit}
                                className="flex-1"
                                disabled={isSavingEdit}
                            >
                                {isSavingEdit ? (
                                    <span className="flex items-center gap-2">
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        Saving...
                                    </span>
                                ) : (
                                    'Submit'
                                )}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {isDeleteModalOpen && (
                <div className="fixed inset-0 bg-foreground/40 flex items-center justify-center z-50 p-4">
                    <div className="bg-surface rounded-2xl max-w-md w-full shadow-xl overflow-hidden">
                        <div className="p-6 text-center">
                            <div className="w-16 h-16 bg-chip-red rounded-full flex items-center justify-center mx-auto mb-4">
                                <Trash2 className="w-8 h-8 text-chip-red-ink" />
                            </div>
                            <h3 className="text-xl font-semibold text-ink mb-2">Delete Property</h3>
                            <p className="text-ink-muted mb-6">
                                Are you sure you want to delete this property? This action cannot be undone.
                            </p>
                            <div className="flex gap-3">
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setIsDeleteModalOpen(false);
                                        setPropertyToDelete(null);
                                    }}
                                    className="flex-1"
                                    disabled={isDeleting}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    onClick={confirmDelete}
                                    className="flex-1 bg-destructive hover:bg-destructive/90 text-primary-foreground"
                                    disabled={isDeleting}
                                >
                                    {isDeleting ? (
                                        <span className="flex items-center gap-2">
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            Deleting...
                                        </span>
                                    ) : (
                                        'Delete'
                                    )}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Toast Notification */}
            {toast && (
                <div className={`fixed bottom-24 md:bottom-6 right-6 z-50 px-6 py-4 rounded-xl shadow-lg flex items-center gap-3 transform transition-all duration-300 ${toast.type === 'success'
                    ? 'bg-chip-green text-chip-green-ink'
                    : 'bg-chip-red text-chip-red-ink'
                    }`}>
                    {toast.type === 'success' ? (
                        <div className="w-6 h-6 bg-surface/20 rounded-full flex items-center justify-center">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                        </div>
                    ) : (
                        <AlertCircle className="w-6 h-6" />
                    )}
                    <span className="font-medium">{toast.message}</span>
                </div>
            )}
        </div>
    )
}

// useSearchParams (for ?status=) needs a Suspense boundary for static prerendering.
const ManagePropertiesPage = () => (
    <Suspense fallback={<PropertiesSkeleton />}>
        <Page />
    </Suspense>
)

export default ManagePropertiesPage
