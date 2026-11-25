"use client";

import React, { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { Upload, Loader2, X, AlertCircle, CheckCircle, FileText, AlertTriangle, ShieldAlert, FileUp, ArrowLeft, Eye } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useRouter, useSearchParams } from 'next/navigation';
import { propertyAPI, documentAPI, processAPI, billingAPI, CreatePropertyRequest, getCurrentUserId, ApiError, PropertyResponse, PropertyConflict, CanAddPropertyResponse } from '@/lib/api';
import { getPlanLimitError, resolvePlanLimitAction, uploadSlots, type LimitAction } from '@/lib/property-quota';
import { useUploadQuota } from '@/lib/use-upload-quota';
import NegotiatedWinsForm from '@/components/manage-properties/negotiated-wins-form';
import BulkUpload from '@/components/manage-properties/bulk-upload';
import { UpgradeModal } from '@/components/billing/upgrade-modal';
import { PlanLimitNotice } from '@/components/billing/plan-limit-notice';

type FlowType = 'pdf' | 'manual' | 'bulk';
type PdfStep = 1 | 2;

/**
 * Build the last-sale payload from the (string) form fields. Each field is omitted when blank so
 * we never overwrite an extracted/stored value with null (the API keeps what it has when omitted).
 */
function buildLastSaleFields(
    lastSalePrice: string,
    lastSaleDate: string,
): { last_sale_price?: number; last_sale_date?: string } {
    const out: { last_sale_price?: number; last_sale_date?: string } = {};
    const priceStr = lastSalePrice.trim();
    if (priceStr !== '') {
        const n = Number(priceStr);
        if (!isNaN(n) && n >= 0) out.last_sale_price = Math.round(n);
    }
    if (lastSaleDate) out.last_sale_date = lastSaleDate;
    return out;
}

const AddPropertyPage = () => {
    const router = useRouter();
    const searchParams = useSearchParams();
    const draftId = searchParams.get('draft');

    // Flow selection
    const [activeFlow, setActiveFlow] = useState<FlowType>('pdf');
    const [pdfStep, setPdfStep] = useState<PdfStep>(draftId ? 2 : 1);
    // Whether the bulk-upload flow is showing its review (results) state
    const [bulkReviewing, setBulkReviewing] = useState(false);
    // Loading an existing draft via the ?draft= query param (avoids flashing the upload UI)
    const [isLoadingDraft, setIsLoadingDraft] = useState<boolean>(!!draftId);

    // PDF-first flow state
    const [pdfFile, setPdfFile] = useState<File | null>(null);
    const [pdfDocType, setPdfDocType] = useState<'4point' | 'home_inspection'>('home_inspection');
    const [isExtracting, setIsExtracting] = useState(false);
    const [draftPropertyId, setDraftPropertyId] = useState<string | null>(draftId);
    const [draftProperty, setDraftProperty] = useState<PropertyResponse | null>(null);
    const [uploadFilename, setUploadFilename] = useState<string>('');
    const [processingMessage, setProcessingMessage] = useState<string>('');
    const [confirmProgress, setConfirmProgress] = useState<string>('');

    // Second document upload for PDF flow (optional)
    const [secondDocFile, setSecondDocFile] = useState<File | null>(null);
    const secondDocInputRef = useRef<HTMLInputElement>(null);

    const pdfInputRef = useRef<HTMLInputElement>(null);

    // Manual flow form data (shared with PDF review step)
    const [formData, setFormData] = useState({
        address: '',
        city: '',
        state: '',
        zipCode: '',
        clientName: '',
        inspectionDate: '',
        negotiatedWins: '',
        // Last sale (captured at extraction, editable here). May be empty → agent fills in.
        // Drives appreciation, so encourage agents to complete it.
        lastSalePrice: '',
        lastSaleDate: '',
    });

    // Separate state for each document type (manual flow only)
    const [fourPointFile, setFourPointFile] = useState<File | null>(null);
    const [homeInspectionFile, setHomeInspectionFile] = useState<File | null>(null);

    // Refs for file inputs
    const fourPointInputRef = useRef<HTMLInputElement>(null);
    const homeInspectionInputRef = useRef<HTMLInputElement>(null);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<string>('');

    // Error modal state
    const [showErrorModal, setShowErrorModal] = useState(false);
    const [errorModalTitle, setErrorModalTitle] = useState('');
    const [errorModalMessage, setErrorModalMessage] = useState('');
    const [isFormShaking, setIsFormShaking] = useState(false);

    // Agent-to-agent address conflict (409 from /confirm). When set, the conflict
    // modal is shown; "Confirm New Inspection" re-submits with confirm_conflict=true.
    const [conflict, setConflict] = useState<{
        message: string;
        canOverride: boolean;
        existingDate?: string | null;
        newDate?: string | null;
    } | null>(null);
    const [isOverriding, setIsOverriding] = useState(false);
    // Non-recallable-Twilio warning returned by a successful takeover; shown on the success screen.
    const [successWarning, setSuccessWarning] = useState<string | null>(null);

    const [canAddProperty, setCanAddProperty] = useState<CanAddPropertyResponse | null>(null);
    const [isCheckingLimit, setIsCheckingLimit] = useState(true);
    const [upgradeOpen, setUpgradeOpen] = useState(false);
    const [isOpeningPortal, setIsOpeningPortal] = useState(false);

    // Upload slots (drafts block new uploads). Not needed when confirming an existing draft.
    const { blocker: uploadBlocker, refresh: refreshUploadQuota } = useUploadQuota(!draftId);
    // Plan-limit (402) outcome of the last upload / confirm / create, with the button to show.
    const [limitNotice, setLimitNotice] = useState<{ action: LimitAction; message: string; note?: string } | null>(null);

    /** Show the right limit button for a 402. Returns false when `err` isn't a 402. */
    const showPlanLimit = useCallback(async (err: unknown, note?: string): Promise<boolean> => {
        const info = getPlanLimitError(err);
        if (!info) return false;
        const action = await resolvePlanLimitAction(info.requiresSubscription);
        setError(null);
        setLimitNotice({ action, message: info.message, note });
        return true;
    }, []);

    const switchFlow = (flow: FlowType) => {
        setActiveFlow(flow);
        setLimitNotice(null);
    };

    // Open the Stripe billing portal so the user can fix a failed payment.
    const handleUpdatePayment = useCallback(async () => {
        setIsOpeningPortal(true);
        try {
            const { portal_url } = await billingAPI.getPortalLink();
            window.location.href = portal_url;
        } catch (err) {
            console.error('Error opening billing portal:', err);
            setIsOpeningPortal(false);
        }
    }, []);

    // Check property limit on mount (skip if loading an existing draft)
    useEffect(() => {
        const checkLimit = async () => {
            // Skip limit check when confirming an existing draft
            if (draftId) {
                setIsCheckingLimit(false);
                return;
            }

            const userId = getCurrentUserId();
            if (!userId) return;

            try {
                const limit = await billingAPI.canAddProperty();
                setCanAddProperty(limit);
            } catch (err) {
                console.error('Error checking property limit:', err);
            } finally {
                setIsCheckingLimit(false);
            }
        };
        checkLimit();
    }, [draftId]);

    // Handle draft query param - load existing draft property
    useEffect(() => {
        if (draftId) {
            const loadDraft = async () => {
                try {
                    setIsExtracting(true);
                    setError(null);
                    const property = await propertyAPI.getProperty(draftId);

                    if (!property.is_draft) {
                        // Property is already confirmed, redirect
                        router.push('/manage-properties');
                        return;
                    }

                    setDraftPropertyId(draftId);
                    setActiveFlow('pdf');
                    setPdfStep(2);

                    // Pre-populate form with property data
                    setFormData({
                        address: property.address || '',
                        city: property.city || '',
                        state: property.state || '',
                        zipCode: property.zip_code || '',
                        clientName: property.client_name || '',
                        inspectionDate: property.inspection_date ? property.inspection_date.split('T')[0] : '',
                        negotiatedWins: property.negotiated_wins || '',
                        lastSalePrice: property.last_sale_price != null ? String(property.last_sale_price) : '',
                        lastSaleDate: property.last_sale_date ? property.last_sale_date.split('T')[0] : '',
                    });
                } catch (err) {
                    console.error('Error loading draft property:', err);
                    setError(err instanceof Error ? err.message : 'Failed to load draft property');
                } finally {
                    setIsExtracting(false);
                    setIsLoadingDraft(false);
                }
            };
            loadDraft();
        }
    }, [draftId, router]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
        if (error) setError(null);
    };

    const handlePdfSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            if (file.type !== 'application/pdf') {
                setError('Please upload a PDF file only');
                return;
            }
            setPdfFile(file);
            setError(null);
        }
    };

    const removePdfFile = () => {
        setPdfFile(null);
        if (pdfInputRef.current) {
            pdfInputRef.current.value = '';
        }
    };

    const handleSecondDocSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            if (file.type !== 'application/pdf') {
                setError('Please upload a PDF file only');
                return;
            }
            setSecondDocFile(file);
            setError(null);
        }
    };

    const removeSecondDocFile = () => {
        setSecondDocFile(null);
        if (secondDocInputRef.current) {
            secondDocInputRef.current.value = '';
        }
    };

    const handleFourPointSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setFourPointFile(e.target.files[0]);
        }
    };

    const handleHomeInspectionSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setHomeInspectionFile(e.target.files[0]);
        }
    };

    const removeFourPointFile = () => {
        setFourPointFile(null);
        if (fourPointInputRef.current) {
            fourPointInputRef.current.value = '';
        }
    };

    const removeHomeInspectionFile = () => {
        setHomeInspectionFile(null);
        if (homeInspectionInputRef.current) {
            homeInspectionInputRef.current.value = '';
        }
    };

    // Step 1: Upload PDF and extract data (async — handles 202 response)
    const handlePdfUpload = async () => {
        if (!pdfFile) {
            setError('Please select a PDF file to upload');
            setIsFormShaking(true);
            setTimeout(() => setIsFormShaking(false), 500);
            return;
        }

        const userId = getCurrentUserId();
        if (!userId) {
            setError('User not logged in. Please login first.');
            return;
        }

        if (uploadBlocker) return; // Banner already explains why; the button is disabled too.

        setIsExtracting(true);
        setError(null);
        setLimitNotice(null);
        setProcessingMessage('Uploading document...');

        try {
            // Upload returns 202 Accepted immediately
            const uploadResult = await propertyAPI.uploadAndExtract(pdfFile, pdfDocType);
            setUploadFilename(uploadResult.filename);
            setProcessingMessage(`Processing ${uploadResult.filename}... Extracting data and uploading document.`);

            // Poll for the draft property to appear
            const draft = await propertyAPI.pollForNewDraft(30, 2000);

            if (!draft) {
                setProcessingMessage('');
                setError('Processing is taking longer than expected. Please check your properties list later.');
                setIsExtracting(false);
                return;
            }

            setDraftPropertyId(draft.property_id);

            // Fetch full property with extracted data
            const property = await propertyAPI.getProperty(draft.property_id);
            setDraftProperty(property);

            // Pre-populate form with extracted data
            setFormData(prev => ({
                ...prev,
                clientName: property.client_name || '',
                address: property.address || '',
                city: property.city || '',
                state: property.state || '',
                zipCode: property.zip_code || '',
                inspectionDate: property.inspection_date ? property.inspection_date.split('T')[0] : '',
                lastSalePrice: property.last_sale_price != null ? String(property.last_sale_price) : '',
                lastSaleDate: property.last_sale_date ? property.last_sale_date.split('T')[0] : '',
            }));

            setProcessingMessage('');
            setPdfStep(2);
        } catch (err) {
            setProcessingMessage('');
            if (await showPlanLimit(err)) {
                // 402: no confirmable slots left. Keep the quota banner in sync too.
                refreshUploadQuota();
            } else if (err instanceof ApiError && err.status === 400) {
                // A 400 is either "drafts fill your slots" or a bad file / doc_type. Don't parse the
                // text: refetch the quota. If there are no slots, the drafts banner explains it.
                const quota = await refreshUploadQuota();
                if (!quota || uploadSlots(quota) > 0) {
                    setError(err.message);
                }
            } else {
                console.error('Error uploading PDF:', err);
                setError(err instanceof Error ? err.message : 'Failed to upload and extract PDF. Please try again.');
            }
        } finally {
            setIsExtracting(false);
        }
    };

    // Step 2: Confirm draft property (form submit). Validates, then confirms.
    const handlePdfConfirm = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!validatePdfReviewForm()) {
            setIsFormShaking(true);
            setTimeout(() => setIsFormShaking(false), 500);
            return;
        }

        await submitConfirm(false);
    };

    /**
     * Confirms the draft property. Shared by the initial submit and the conflict
     * override. When `confirmConflict` is true, the backend will transfer the address
     * away from the other agent's plan (only if this inspection date is strictly newer).
     */
    const submitConfirm = async (confirmConflict: boolean) => {
        if (!draftPropertyId) {
            setError('No draft property found. Please start over.');
            return;
        }

        if (confirmConflict) {
            setIsOverriding(true);
        } else {
            setIsSubmitting(true);
        }
        setError(null);
        setLimitNotice(null);
        setConfirmProgress(confirmConflict ? 'Overriding existing plan...' : 'Confirming property...');

        try {
            const confirmData = {
                client_name: formData.clientName.trim(),
                address: formData.address.trim(),
                city: formData.city.trim(),
                state: formData.state.trim(),
                zip_code: formData.zipCode.trim(),
                inspection_date: formData.inspectionDate || '',
                negotiated_wins: formData.negotiatedWins.trim() || null,
                ...buildLastSaleFields(formData.lastSalePrice, formData.lastSaleDate),
                ...(confirmConflict ? { confirm_conflict: true } : {}),
            };

            const result = await propertyAPI.confirm(draftPropertyId, confirmData);
            console.log('Property confirmed:', result);

            setConflict(null);
            // Surface the takeover warning (e.g. already-dispatched Twilio messages) on the success screen.
            setSuccessWarning(result.warning ?? null);

            // Upload second document if provided
            if (secondDocFile && draftPropertyId) {
                setConfirmProgress('Uploading second document...');
                try {
                    const secondDocType: '4point' | 'home_inspection' =
                        pdfDocType === 'home_inspection' ? '4point' : 'home_inspection';
                    await documentAPI.upload(draftPropertyId, [secondDocFile], [secondDocType]);
                    console.log('Second document uploaded successfully');
                } catch (uploadErr) {
                    console.error('Failed to upload second document:', uploadErr);
                    // Don't fail the whole flow if second doc upload fails
                }
            }

            setConfirmProgress('');
            setSuccess(true);

            setTimeout(() => {
                router.push('/manage-properties');
            }, 2000);
        } catch (err) {
            setConfirmProgress('');

            const detail = err instanceof ApiError ? (err.detail as PropertyConflict | undefined) : undefined;
            if (await showPlanLimit(err, 'Your edits are saved to this draft. Confirm again once your plan allows it.')) {
                // 402: the backend already saved the edits to the draft. Leave the form as-is so
                // the user can confirm again (same body) after upgrading / fixing payment.
                setConflict(null);
            } else if (err instanceof ApiError && err.status === 409 && detail?.conflict) {
                // Expected control-flow outcome — the address belongs to another agent's active
                // plan. Surface it as the conflict modal; don't log it as an error.
                setConflict({
                    message: detail.message || err.message,
                    canOverride: detail.can_override === true,
                    existingDate: detail.existing_inspection_date ?? null,
                    newDate: detail.new_inspection_date ?? null,
                });
            } else {
                console.error('Error confirming property:', err);
                setError(err instanceof Error ? err.message : 'Failed to confirm property. Please try again.');
            }
        } finally {
            setIsSubmitting(false);
            setIsOverriding(false);
        }
    };

    // Format an inspection date for display in the conflict modal; falls back to the raw value.
    const formatConflictDate = (value?: string | null): string | null => {
        if (!value) return null;
        const parsed = new Date(value);
        return isNaN(parsed.getTime())
            ? value
            : parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    };



    const validatePdfReviewForm = (): boolean => {
        if (!formData.clientName.trim()) {
            setError('Client Name is required');
            return false;
        }
        if (/^\d+$/.test(formData.clientName.trim())) {
            setError('Client Name cannot be purely numeric');
            return false;
        }
        if (!formData.address.trim()) {
            setError('Address is required');
            return false;
        }
        if (!formData.city.trim()) {
            setError('City is required');
            return false;
        }
        if (/^\d+$/.test(formData.city.trim())) {
            setError('City cannot be purely numeric');
            return false;
        }
        if (!formData.state.trim()) {
            setError('State is required');
            return false;
        }
        if (!formData.zipCode.trim()) {
            setError('Zip Code is required');
            return false;
        }
        if (!/^\d{5}(-\d{4})?$/.test(formData.zipCode.trim())) {
            setError('Please enter a valid Zip Code (e.g., 12345 or 12345-6789)');
            return false;
        }
        return true;
    };

    const validateManualForm = (): boolean => {
        if (!formData.clientName.trim()) {
            setError('Client Name is required');
            return false;
        }
        if (/^\d+$/.test(formData.clientName.trim())) {
            setError('Client Name cannot be purely numeric');
            return false;
        }
        if (!formData.address.trim()) {
            setError('Address is required');
            return false;
        }
        if (!formData.city.trim()) {
            setError('City is required');
            return false;
        }
        if (/^\d+$/.test(formData.city.trim())) {
            setError('City cannot be purely numeric');
            return false;
        }
        if (!formData.state.trim()) {
            setError('State is required');
            return false;
        }
        if (!formData.zipCode.trim()) {
            setError('Zip Code is required');
            return false;
        }
        if (!/^\d{5}(-\d{4})?$/.test(formData.zipCode.trim())) {
            setError('Please enter a valid Zip Code (e.g., 12345 or 12345-6789)');
            return false;
        }
        if (!fourPointFile && !homeInspectionFile) {
            setError('At least one document is required. Please upload a 4-Point or Home Inspection file.');
            return false;
        }
        return true;
    };

    const handleManualSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!validateManualForm()) {
            setIsFormShaking(true);
            setTimeout(() => setIsFormShaking(false), 500);
            return;
        }

        setIsSubmitting(true);
        setError(null);
        setLimitNotice(null);
        setUploadProgress('');

        try {
            const userId = getCurrentUserId();
            if (!userId) {
                throw new Error('User not logged in. Please login first.');
            }

            setUploadProgress('Creating property...');

            const location = `${formData.city.trim()}, ${formData.state.trim()}`;

            const propertyData: CreatePropertyRequest = {
                property_name: formData.address.trim(),
                location: location,
                address: formData.address.trim(),
                zip_code: formData.zipCode.trim(),
                client_name: formData.clientName.trim(),
                negotiated_wins: formData.negotiatedWins.trim() || null,
                city: formData.city.trim(),
                state: formData.state.trim(),
                ...buildLastSaleFields(formData.lastSalePrice, formData.lastSaleDate),
            };

            const createdProperty = await propertyAPI.create(propertyData);
            console.log('Property created:', createdProperty);

            const filesToUpload: File[] = [];
            const docTypes: ('4point' | 'home_inspection')[] = [];

            if (fourPointFile) {
                filesToUpload.push(fourPointFile);
                docTypes.push('4point');
            }
            if (homeInspectionFile) {
                filesToUpload.push(homeInspectionFile);
                docTypes.push('home_inspection');
            }

            if (filesToUpload.length > 0) {
                setUploadProgress(`Uploading ${filesToUpload.length} document(s)...`);

                try {
                    await documentAPI.upload(createdProperty.property_id, filesToUpload, docTypes);
                    console.log('Documents uploaded successfully');
                    setUploadProgress('Documents uploaded successfully!');
                } catch (uploadError) {
                    console.error('Failed to upload documents:', uploadError);
                    const errorMessage = uploadError instanceof Error ? uploadError.message : 'Upload failed';

                    setErrorModalTitle('Document Upload Failed');
                    setErrorModalMessage(errorMessage + '\n\nThe property was created successfully, but documents could not be uploaded.');
                    setShowErrorModal(true);

                    setIsSubmitting(false);
                    return;
                }

                setUploadProgress('Starting document processing...');

                try {
                    const processResult = await processAPI.start({
                        property_id: createdProperty.property_id,
                    });
                    console.log('Process started:', processResult);
                    setUploadProgress('Processing started successfully!');
                } catch (processError) {
                    console.error('Failed to start process:', processError);
                    setUploadProgress('Property created, but processing could not be started.');
                }
            }

            setSuccess(true);
            setUploadProgress('');

            setTimeout(() => {
                router.push('/manage-properties');
            }, 2000);

        } catch (err) {
            setUploadProgress('');
            if (!(await showPlanLimit(err))) {
                console.error('Error submitting form:', err);
                setError(err instanceof Error ? err.message : 'Failed to add property. Please try again.');
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    // Loading state while checking limit
    if (isCheckingLimit) {
        return (
            <div className="flex h-screen items-center justify-center bg-gray-50 dark:bg-[#0f0f0f]">
                <div className="flex flex-col items-center gap-3">
                    <Loader2 className="h-8 w-8 animate-spin text-[#E8730A]" />
                    <p className="text-gray-500 dark:text-gray-400 text-sm">Verifying subscription status...</p>
                </div>
            </div>
        );
    }

    // Limit reached state
    if (canAddProperty && !canAddProperty.allowed) {
        const managesBilling = canAddProperty.billing_action === "manage_billing" || canAddProperty.past_due;
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-[#0f0f0f] p-6 flex items-center justify-center">
                <Card className="max-w-md w-full p-8 rounded-[32px] border-0 dark:bg-[#1a1a1a] dark:border dark:border-white/10 shadow-xl text-center">
                    <div className="w-16 h-16 bg-amber-50 dark:bg-amber-500/15 rounded-full flex items-center justify-center mx-auto mb-6">
                        <ShieldAlert className="w-8 h-8 text-amber-500" />
                    </div>
                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                        {managesBilling ? "Billing Needs Attention" : "Limit Reached"}
                    </h2>
                    <p className="text-gray-600 dark:text-gray-300 mb-8 whitespace-pre-wrap">
                        {canAddProperty.reason || "You have reached the limit of properties for your current plan."}
                    </p>

                    <div className="space-y-3">
                        {managesBilling ? (
                            <Button
                                onClick={handleUpdatePayment}
                                disabled={isOpeningPortal}
                                className="w-full rounded-full h-12 font-bold"
                            >
                                {isOpeningPortal ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    "Manage Billing"
                                )}
                            </Button>
                        ) : canAddProperty.requires_subscription ? (
                            <Button
                                onClick={() => setUpgradeOpen(true)}
                                className="w-full rounded-full h-12 font-bold"
                            >
                                View Plans
                            </Button>
                        ) : (
                            <Button
                                onClick={() => setUpgradeOpen(true)}
                                className="w-full rounded-full h-12 font-bold"
                            >
                                Upgrade Plan
                            </Button>
                        )}
                        <Button
                            variant="ghost"
                            onClick={() => router.push('/manage-properties')}
                            className="w-full text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 rounded-full h-12"
                        >
                            Back to Properties
                        </Button>
                    </div>
                </Card>

                <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} onChanged={() => { billingAPI.canAddProperty().then(setCanAddProperty).catch(() => setError("Could not recheck property access. Please refresh the page.")); }} />
            </div>
        );
    }

    // Success state
    if (success) {
        return (
            <div className="flex flex-col h-full items-center justify-center">
                <div className="text-center p-8">
                    <div className="w-16 h-16 bg-green-100 dark:bg-green-500/15 rounded-full flex items-center justify-center mx-auto mb-4">
                        <CheckCircle className="w-8 h-8 text-green-600" />
                    </div>
                    <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-2">Property Added Successfully!</h2>
                    <p className="text-gray-600 dark:text-gray-300">Redirecting to your properties...</p>
                    {successWarning && (
                        <div className="mt-5 mx-auto max-w-md text-left p-4 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-start gap-3">
                            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                            <p className="text-amber-800 dark:text-amber-300 text-sm">{successWarning}</p>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // PDF Step 1: Upload
    const renderPdfUploadStep = () => (
        <div className="space-y-6">
            <div className="text-center mb-8">
                <div className="w-16 h-16 bg-[#E8730A]/10 rounded-full flex items-center justify-center mx-auto mb-4">
                    <FileUp className="w-8 h-8 text-[#E8730A]" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Upload Property Document</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">
                    Select the document type and upload a PDF. We will automatically extract the property details for you.
                </p>
            </div>

            {/* No upload slots: drafts banner or plan-limit button (a 402 notice above takes precedence) */}
            {uploadBlocker && !limitNotice && (
                <PlanLimitNotice
                    action={uploadBlocker.action}
                    message={uploadBlocker.message}
                    onPlanChanged={refreshUploadQuota}
                />
            )}

            {/* Document Type Selector */}
            <div className="grid grid-cols-2 gap-3">
                <button
                    type="button"
                    onClick={() => setPdfDocType('4point')}
                    className={`py-3 px-4 rounded-xl border-2 text-sm font-medium transition-all ${
                        pdfDocType === '4point'
                            ? 'border-[#E8730A] bg-[#E8730A]/10 text-[#E8730A]'
                            : 'border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:border-gray-300'
                    }`}
                >
                    4-Point Inspection
                </button>
                <button
                    type="button"
                    onClick={() => setPdfDocType('home_inspection')}
                    className={`py-3 px-4 rounded-xl border-2 text-sm font-medium transition-all ${
                        pdfDocType === 'home_inspection'
                            ? 'border-[#E8730A] bg-[#E8730A]/10 text-[#E8730A]'
                            : 'border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:border-gray-300'
                    }`}
                >
                    Home Inspection
                </button>
            </div>

            <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf"
                onChange={handlePdfSelect}
                className="hidden"
                disabled={isExtracting || !!uploadBlocker}
            />

            {!pdfFile ? (
                <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    disabled={isExtracting || !!uploadBlocker}
                    className={`w-full h-[200px] rounded-[16px] border-2 border-dashed border-[#E8730A] dark:border-white/15 bg-white dark:bg-white/5 hover:bg-[#F8FAFC] transition-colors flex flex-col items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed ${isFormShaking ? 'animate-shake' : ''}`}
                >
                    <Upload className="w-10 h-10 text-[#E8730A]" />
                    <span className="text-base font-medium text-[#E8730A]">Click to Upload PDF</span>
                    <span className="text-xs text-[#9CA3AF]">
                        {pdfDocType === '4point' ? '4-Point Inspection report' : 'Home Inspection report'}
                    </span>
                </button>
            ) : (
                <div className="w-full rounded-[16px] border-2 border-solid border-[#10B981] bg-[#F0FDF4] p-6 relative">
                    <button
                        type="button"
                        onClick={removePdfFile}
                        disabled={isExtracting}
                        className="absolute top-3 right-3 text-red-500 hover:text-red-700 disabled:opacity-50"
                    >
                        <X className="w-5 h-5" />
                    </button>
                    <div className="flex items-center gap-4">
                        <FileText className="w-10 h-10 text-[#10B981]" />
                        <div>
                            <p className="text-sm font-medium text-[#10B981]">{pdfFile.name}</p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">{(pdfFile.size / 1024 / 1024).toFixed(2)} MB</p>
                        </div>
                    </div>
                </div>
            )}

            {isExtracting && (
                <div className="flex flex-col items-center justify-center gap-2 py-4">
                    <div className="flex items-center gap-3">
                        <Loader2 className="w-5 h-5 animate-spin text-[#E8730A]" />
                        <span className="text-sm text-[#E8730A]">{processingMessage || 'Extracting data from PDF...'}</span>
                    </div>
                    {processingMessage && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">This may take up to a minute. Your document is being processed in the background.</p>
                    )}
                </div>
            )}

            <Button
                type="button"
                onClick={handlePdfUpload}
                disabled={!pdfFile || isExtracting || !!uploadBlocker}
                className="w-full h-[48px] rounded-full text-white text-sm font-medium hover:opacity-90 transition-all duration-300"
                style={{ background: '#E8730A', fontFamily: 'Roboto', fontWeight: 500 }}
            >
                {isExtracting ? (
                    <span className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {processingMessage ? 'Processing...' : 'Extracting...'}
                    </span>
                ) : (
                    'Extract Data'
                )}
            </Button>
        </div>
    );

    // Shared property form fields (used by both PDF review and manual flow)
    const renderPropertyFormFields = (isPdfReview: boolean = false) => (
        <>
            {/* Row 1: Client Name and Address */}
            <div>
                <label className="block text-sm font-medium text-[#374151] dark:text-gray-300 mb-2">
                    Client Name <span className="text-red-500">*</span>
                </label>
                <Input
                    type="text"
                    name="clientName"
                    placeholder="Enter client name"
                    value={formData.clientName}
                    onChange={handleInputChange}
                    disabled={isSubmitting}
                    className="h-[48px] w-full rounded-[8px] border border-[#D9D9D9] dark:border-white/10 bg-white dark:bg-white/5 px-4 text-sm text-[#1E1E1E] dark:text-white placeholder:text-[#9CA3AF] focus-visible:ring-1 focus-visible:ring-[#E8730A] focus-visible:border-[#E8730A] disabled:opacity-50"
                />
            </div>
            <div>
                <label className="block text-sm font-medium text-[#374151] dark:text-gray-300 mb-2">
                    Address <span className="text-red-500">*</span>
                </label>
                <Input
                    type="text"
                    name="address"
                    placeholder="Enter street address"
                    value={formData.address}
                    onChange={handleInputChange}
                    disabled={isSubmitting}
                    className="h-[48px] w-full rounded-[8px] border border-[#D9D9D9] dark:border-white/10 bg-white dark:bg-white/5 px-4 text-sm text-[#1E1E1E] dark:text-white placeholder:text-[#9CA3AF] focus-visible:ring-1 focus-visible:ring-[#E8730A] focus-visible:border-[#E8730A] disabled:opacity-50"
                />
            </div>

            {/* Row 2: City and State */}
            <div>
                <label className="block text-sm font-medium text-[#374151] dark:text-gray-300 mb-2">
                    City <span className="text-red-500">*</span>
                </label>
                <Input
                    type="text"
                    name="city"
                    placeholder="Enter city"
                    value={formData.city}
                    onChange={handleInputChange}
                    disabled={isSubmitting}
                    className="h-[48px] w-full rounded-[8px] border border-[#D9D9D9] dark:border-white/10 bg-white dark:bg-white/5 px-4 text-sm text-[#1E1E1E] dark:text-white placeholder:text-[#9CA3AF] focus-visible:ring-1 focus-visible:ring-[#E8730A] focus-visible:border-[#E8730A] disabled:opacity-50"
                />
            </div>
            <div>
                <label className="block text-sm font-medium text-[#374151] dark:text-gray-300 mb-2">
                    State <span className="text-red-500">*</span>
                </label>
                <Input
                    type="text"
                    name="state"
                    placeholder="Enter state"
                    value={formData.state}
                    onChange={handleInputChange}
                    disabled={isSubmitting}
                    className="h-[48px] w-full rounded-[8px] border border-[#D9D9D9] dark:border-white/10 bg-white dark:bg-white/5 px-4 text-sm text-[#1E1E1E] dark:text-white placeholder:text-[#9CA3AF] focus-visible:ring-1 focus-visible:ring-[#E8730A] focus-visible:border-[#E8730A] disabled:opacity-50"
                />
            </div>

            {/* Row 3: Zip Code and Inspection Date */}
            <div>
                <label className="block text-sm font-medium text-[#374151] dark:text-gray-300 mb-2">
                    Zip Code <span className="text-red-500">*</span>
                </label>
                <Input
                    type="text"
                    name="zipCode"
                    placeholder="Enter zip code"
                    value={formData.zipCode}
                    onChange={handleInputChange}
                    disabled={isSubmitting}
                    className="h-[48px] w-full rounded-[8px] border border-[#D9D9D9] dark:border-white/10 bg-white dark:bg-white/5 px-4 text-sm text-[#1E1E1E] dark:text-white placeholder:text-[#9CA3AF] focus-visible:ring-1 focus-visible:ring-[#E8730A] focus-visible:border-[#E8730A] disabled:opacity-50"
                />
            </div>
            <div>
                <label className="block text-sm font-medium text-[#374151] dark:text-gray-300 mb-2">
                    Inspection Date
                </label>
                <Input
                    type="date"
                    name="inspectionDate"
                    value={formData.inspectionDate}
                    onChange={handleInputChange}
                    disabled={isSubmitting}
                    className="h-[48px] w-full rounded-[8px] border border-[#D9D9D9] dark:border-white/10 bg-white dark:bg-white/5 px-4 text-sm text-[#1E1E1E] dark:text-white placeholder:text-[#9CA3AF] focus-visible:ring-1 focus-visible:ring-[#E8730A] focus-visible:border-[#E8730A] disabled:opacity-50"
                />
            </div>

            {/* Row 4: Last Sale Price and Date (drives appreciation; may be empty → agent fills in) */}
            <div>
                <label className="block text-sm font-medium text-[#374151] dark:text-gray-300 mb-2">
                    Last Sale Price
                </label>
                <Input
                    type="number"
                    name="lastSalePrice"
                    min="0"
                    step="1"
                    placeholder="e.g. 500000"
                    value={formData.lastSalePrice}
                    onChange={handleInputChange}
                    disabled={isSubmitting}
                    className="h-[48px] w-full rounded-[8px] border border-[#D9D9D9] dark:border-white/10 bg-white dark:bg-white/5 px-4 text-sm text-[#1E1E1E] dark:text-white placeholder:text-[#9CA3AF] focus-visible:ring-1 focus-visible:ring-[#E8730A] focus-visible:border-[#E8730A] disabled:opacity-50"
                />
            </div>
            <div>
                <label className="block text-sm font-medium text-[#374151] dark:text-gray-300 mb-2">
                    Last Sale Date
                </label>
                <Input
                    type="date"
                    name="lastSaleDate"
                    value={formData.lastSaleDate}
                    onChange={handleInputChange}
                    disabled={isSubmitting}
                    className="h-[48px] w-full rounded-[8px] border border-[#D9D9D9] dark:border-white/10 bg-white dark:bg-white/5 px-4 text-sm text-[#1E1E1E] dark:text-white placeholder:text-[#9CA3AF] focus-visible:ring-1 focus-visible:ring-[#E8730A] focus-visible:border-[#E8730A] disabled:opacity-50"
                />
            </div>
            <p className="col-span-1 md:col-span-2 -mt-2 text-xs text-[#9CA3AF] dark:text-gray-400">
                Used to calculate appreciation. Pre-filled from sale records when available — add it here if blank.
            </p>

            {/* Negotiated Wins */}
            <div className="col-span-1 md:col-span-2 mt-4">
                <label className="block text-sm font-medium text-[#374151] dark:text-gray-300 mb-2">
                    Negotiated Wins
                </label>
                <NegotiatedWinsForm
                    value={formData.negotiatedWins}
                    onChange={(value) => setFormData(prev => ({ ...prev, negotiatedWins: value }))}
                    disabled={isSubmitting}
                />
                <p className="text-xs text-[#9CA3AF] dark:text-gray-400 mt-1">Document any specific wins achieved during negotiation.</p>
            </div>
        </>
    );

    // PDF Step 2: Review & Confirm
    const renderPdfReviewStep = () => (
        <form onSubmit={handlePdfConfirm} className="w-full pb-10">
            {/* Back button */}
            <button
                type="button"
                onClick={() => {
                    // The draft stays and keeps its upload slot, so refresh the quota banner.
                    refreshUploadQuota();
                    setLimitNotice(null);
                    setPdfStep(1);
                    setPdfFile(null);
                    setPdfDocType('home_inspection');
                    setSecondDocFile(null);
                    setDraftProperty(null);
                    setDraftPropertyId(null);
                    setUploadFilename('');
                    setFormData({
                        address: '',
                        city: '',
                        state: '',
                        zipCode: '',
                        clientName: '',
                        inspectionDate: '',
                        negotiatedWins: '',
                        lastSalePrice: '',
                        lastSaleDate: '',
                    });
                }}
                disabled={isSubmitting}
                className="flex items-center gap-2 text-sm text-[#E8730A] hover:text-[#C45F08] mb-4 disabled:opacity-50"
            >
                <ArrowLeft className="w-4 h-4" />
                Back to Upload
            </button>

            <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">Review Extracted Data</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                    We have extracted the following information from your PDF. Please review and edit as needed before confirming.
                </p>
            </div>

            {draftProperty && (
                <div className="mb-6 p-4 bg-blue-50 dark:bg-blue-500/15 rounded-xl border border-blue-100 dark:border-blue-500/30">
                    <div className="flex items-center gap-2 mb-2">
                        <FileText className="w-4 h-4 text-[#E8730A]" />
                        <span className="text-sm font-medium text-[#E8730A]">{uploadFilename}</span>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 dark:bg-blue-500/15 text-blue-800 dark:text-blue-400 capitalize">
                        {pdfDocType.replace('_', ' ')}
                    </span>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-x-4 md:gap-y-6">
                {renderPropertyFormFields(true)}

                {/* Second Document Upload */}
                <div className="col-span-1 md:col-span-2">
                    <p className="text-sm text-[#6B7280] dark:text-gray-400 mb-3">Upload Second Document (Optional)</p>
                    <input
                        ref={secondDocInputRef}
                        type="file"
                        accept=".pdf"
                        onChange={handleSecondDocSelect}
                        className="hidden"
                        disabled={isSubmitting}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Already uploaded document */}
                        {draftProperty && (
                            <div className="h-[120px] rounded-[16px] border-2 border-solid border-[#10B981] bg-[#F0FDF4] flex flex-col items-center justify-center gap-2 relative">
                                <FileText className="w-6 h-6 text-[#10B981]" />
                                <span className="text-sm font-medium text-[#10B981] capitalize">
                                    {pdfDocType.replace('_', ' ')}
                                </span>
                                <span className="text-xs text-[#6B7280] dark:text-gray-400 truncate max-w-[90%] px-2">{uploadFilename}</span>
                            </div>
                        )}
                        {/* Second document upload slot */}
                        {!secondDocFile ? (
                            <button
                                type="button"
                                onClick={() => secondDocInputRef.current?.click()}
                                disabled={isSubmitting}
                                className="w-full h-[120px] rounded-[16px] border-2 border-dashed border-[#E8730A] dark:border-white/15 bg-white dark:bg-white/5 hover:bg-[#F8FAFC] transition-colors flex flex-col items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Upload className="w-6 h-6 text-[#E8730A]" />
                                <span className="text-sm font-medium text-[#E8730A]">
                                    {pdfDocType === 'home_inspection' ? 'Upload 4-Point File' : 'Upload Home Inspection'}
                                </span>
                                <span className="text-xs text-[#9CA3AF] dark:text-gray-400">PDF format only</span>
                            </button>
                        ) : (
                            <div className="w-full h-[120px] rounded-[16px] border-2 border-solid border-[#10B981] bg-[#F0FDF4] flex flex-col items-center justify-center gap-2 relative">
                                <button
                                    type="button"
                                    onClick={removeSecondDocFile}
                                    disabled={isSubmitting}
                                    className="absolute top-2 right-2 text-red-500 hover:text-red-700 disabled:opacity-50"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                                <FileText className="w-6 h-6 text-[#10B981]" />
                                <span className="text-sm font-medium text-[#10B981]">
                                    {pdfDocType === 'home_inspection' ? '4-Point File' : 'Home Inspection'}
                                </span>
                                <span className="text-xs text-[#6B7280] dark:text-gray-400 truncate max-w-[90%] px-2">{secondDocFile.name}</span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Progress */}
                {confirmProgress && (
                    <div className="col-span-1 md:col-span-2">
                        <div className="flex items-center gap-2 text-sm text-[#E8730A]">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{confirmProgress}</span>
                        </div>
                    </div>
                )}

                {/* Submit Button */}
                <div className="col-span-1 md:col-span-2">
                    <Button
                        type="submit"
                        className={`w-full h-[48px] rounded-full text-white text-sm font-medium hover:opacity-90 transition-all duration-300 ${isFormShaking ? 'animate-shake error-state' : ''}`}
                        style={{
                            background: isFormShaking ? undefined : '#E8730A',
                            fontFamily: 'Roboto',
                            fontWeight: 500
                        }}
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? (
                            <span className="flex items-center gap-2">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Confirming...
                            </span>
                        ) : (
                            'Confirm Property'
                        )}
                    </Button>
                </div>
            </div>
        </form>
    );

    // Manual Entry Form
    const renderManualForm = () => (
        <form onSubmit={handleManualSubmit} className="w-full pb-10">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-x-4 md:gap-y-6">
                {renderPropertyFormFields(false)}

                {/* Document Upload Section */}
                <div className="col-span-1 md:col-span-2">
                    <p className="text-sm text-[#6B7280] dark:text-gray-400 mb-3">Upload Documents (PDF only)</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* 4-Point File Upload */}
                        <div>
                            <input
                                id="fourpoint-upload"
                                ref={fourPointInputRef}
                                type="file"
                                accept=".pdf"
                                onChange={handleFourPointSelect}
                                className="hidden"
                                disabled={isSubmitting}
                            />
                            {!fourPointFile ? (
                                <button
                                    type="button"
                                    onClick={() => fourPointInputRef.current?.click()}
                                    disabled={isSubmitting}
                                    className="w-full h-[120px] rounded-[16px] border-2 border-dashed border-[#E8730A] dark:border-white/15 bg-white dark:bg-white/5 hover:bg-[#F8FAFC] transition-colors flex flex-col items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Upload className="w-6 h-6 text-[#E8730A]" />
                                    <span className="text-sm font-medium text-[#E8730A]">Upload 4-Point File</span>
                                    <span className="text-xs text-[#9CA3AF] dark:text-gray-400">PDF format only</span>
                                </button>
                            ) : (
                                <div className="w-full h-[120px] rounded-[16px] border-2 border-solid border-[#10B981] bg-[#F0FDF4] flex flex-col items-center justify-center gap-2 relative">
                                    <button
                                        type="button"
                                        onClick={removeFourPointFile}
                                        disabled={isSubmitting}
                                        className="absolute top-2 right-2 text-red-500 hover:text-red-700 disabled:opacity-50"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                    <FileText className="w-6 h-6 text-[#10B981]" />
                                    <span className="text-sm font-medium text-[#10B981]">4-Point File</span>
                                    <span className="text-xs text-[#6B7280] dark:text-gray-400 truncate max-w-[90%] px-2">{fourPointFile.name}</span>
                                </div>
                            )}
                        </div>

                        {/* Home Inspection File Upload */}
                        <div>
                            <input
                                id="homeinspection-upload"
                                ref={homeInspectionInputRef}
                                type="file"
                                accept=".pdf"
                                onChange={handleHomeInspectionSelect}
                                className="hidden"
                                disabled={isSubmitting}
                            />
                            {!homeInspectionFile ? (
                                <button
                                    type="button"
                                    onClick={() => homeInspectionInputRef.current?.click()}
                                    disabled={isSubmitting}
                                    className="w-full h-[120px] rounded-[16px] border-2 border-dashed border-[#E8730A] dark:border-white/15 bg-white dark:bg-white/5 hover:bg-[#F8FAFC] transition-colors flex flex-col items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Upload className="w-6 h-6 text-[#E8730A]" />
                                    <span className="text-sm font-medium text-[#E8730A]">Upload Home Inspection File</span>
                                    <span className="text-xs text-[#9CA3AF] dark:text-gray-400">PDF format only</span>
                                </button>
                            ) : (
                                <div className="w-full h-[120px] rounded-[16px] border-2 border-solid border-[#10B981] bg-[#F0FDF4] flex flex-col items-center justify-center gap-2 relative">
                                    <button
                                        type="button"
                                        onClick={removeHomeInspectionFile}
                                        disabled={isSubmitting}
                                        className="absolute top-2 right-2 text-red-500 hover:text-red-700 disabled:opacity-50"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                    <FileText className="w-6 h-6 text-[#10B981]" />
                                    <span className="text-sm font-medium text-[#10B981]">Home Inspection File</span>
                                    <span className="text-xs text-[#6B7280] dark:text-gray-400 truncate max-w-[90%] px-2">{homeInspectionFile.name}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {uploadProgress && (
                        <div className="mt-3 flex items-center gap-2 text-sm text-[#E8730A]">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{uploadProgress}</span>
                        </div>
                    )}
                </div>

                {/* Submit Button */}
                <div className="col-span-1 md:col-span-2">
                    <Button
                        type="submit"
                        className={`w-full h-[48px] rounded-full text-white text-sm font-medium hover:opacity-90 transition-all duration-300 ${isFormShaking ? 'animate-shake error-state' : ''}`}
                        style={{
                            background: isFormShaking ? undefined : '#E8730A',
                            fontFamily: 'Roboto',
                            fontWeight: 500
                        }}
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? (
                            <span className="flex items-center gap-2">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Submitting...
                            </span>
                        ) : (
                            'Submit'
                        )}
                    </Button>
                </div>
            </div>
        </form>
    );

    return (
        <>
            <div className="p-4 md:pt-[41px] md:px-[56px]">
                    {/* Flow Selector Tabs — hidden on review pages (PDF review step & bulk results) */}
                    {!(isLoadingDraft || (activeFlow === 'pdf' && pdfStep === 2) || (activeFlow === 'bulk' && bulkReviewing)) && (
                    <div className="flex gap-2 mb-6 bg-gray-100 dark:bg-white/10 p-1 rounded-xl max-w-lg">
                        <button
                            type="button"
                            onClick={() => switchFlow('pdf')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${
                                activeFlow === 'pdf'
                                    ? 'bg-white dark:bg-[#1a1a1a] text-[#E8730A] shadow-sm'
                                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                            }`}
                        >
                            <FileUp className="w-4 h-4" />
                            Upload PDF
                        </button>
                        <button
                            type="button"
                            onClick={() => switchFlow('bulk')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${
                                activeFlow === 'bulk'
                                    ? 'bg-white dark:bg-[#1a1a1a] text-[#E8730A] shadow-sm'
                                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                            }`}
                        >
                            <Upload className="w-4 h-4" />
                            Bulk Upload
                        </button>
                        <button
                            type="button"
                            onClick={() => switchFlow('manual')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${
                                activeFlow === 'manual'
                                    ? 'bg-white dark:bg-[#1a1a1a] text-[#E8730A] shadow-sm'
                                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                            }`}
                        >
                            <Eye className="w-4 h-4" />
                            Manual Entry
                        </button>
                    </div>
                    )}

                    {/* Error Message */}
                    {error && (
                        <div className="mb-4 p-4 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-lg flex items-center gap-3 max-w-[838px]">
                            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
                            <p className="text-red-700 dark:text-red-400 text-sm">{error}</p>
                            <button onClick={() => setError(null)} className="ml-auto text-red-600 hover:text-red-800">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    )}

                    {/* Plan-limit (402) notice with the right button for the case */}
                    {limitNotice && (
                        <PlanLimitNotice
                            action={limitNotice.action}
                            message={limitNotice.message}
                            note={limitNotice.note}
                            onDismiss={() => setLimitNotice(null)}
                            onPlanChanged={() => {
                                setLimitNotice(null);
                                refreshUploadQuota();
                            }}
                            className="mb-4 max-w-[838px]"
                        />
                    )}

                    {/* Form Content */}
                    {isLoadingDraft ? (
                        <div className="w-full pb-10">
                            <div className="mb-6 space-y-2">
                                <Skeleton className="h-6 w-48" />
                                <Skeleton className="h-4 w-80 max-w-full" />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-x-4 md:gap-y-6">
                                {[...Array(6)].map((_, i) => (
                                    <div key={i} className="space-y-2">
                                        <Skeleton className="h-4 w-28" />
                                        <Skeleton className="h-[48px] w-full rounded-[8px]" />
                                    </div>
                                ))}
                                <div className="col-span-1 md:col-span-2 space-y-2 mt-4">
                                    <Skeleton className="h-4 w-32" />
                                    <Skeleton className="h-[96px] w-full rounded-[8px]" />
                                </div>
                                <div className="col-span-1 md:col-span-2">
                                    <Skeleton className="h-[48px] w-full rounded-full" />
                                </div>
                            </div>
                        </div>
                    ) : activeFlow === 'pdf' ? (
                        pdfStep === 1 ? renderPdfUploadStep() : renderPdfReviewStep()
                    ) : activeFlow === 'bulk' ? (
                        <BulkUpload onNavigateToDraft={(draftId) => router.push(`/manage-properties/add-properties?draft=${draftId}`)} onReviewingChange={setBulkReviewing} />
                    ) : (
                        renderManualForm()
                    )}
                </div>

            {/* Error Modal */}
            {showErrorModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-[#1a1a1a] dark:border dark:border-white/10 rounded-2xl max-w-md w-full shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
                        <div className="p-6">
                            <div className="w-16 h-16 bg-amber-100 dark:bg-amber-500/15 rounded-full flex items-center justify-center mx-auto mb-4">
                                <AlertTriangle className="w-8 h-8 text-amber-600" />
                            </div>

                            <h3 className="text-xl font-semibold text-gray-900 dark:text-white text-center mb-3">
                                {errorModalTitle}
                            </h3>

                            <p className="text-gray-600 dark:text-gray-300 text-center whitespace-pre-line mb-6">
                                {errorModalMessage}
                            </p>

                            <div className="flex gap-3">
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setShowErrorModal(false);
                                        router.push('/manage-properties');
                                    }}
                                    className="flex-1"
                                >
                                    Go to Properties
                                </Button>
                                <Button
                                    onClick={() => setShowErrorModal(false)}
                                    className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                                >
                                    Stay Here
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Address Conflict Modal (agent-to-agent, 409 from /confirm) */}
            {conflict && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-[#1a1a1a] dark:border dark:border-white/10 rounded-2xl max-w-md w-full shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
                        <div className="p-6">
                            <div className="w-16 h-16 bg-amber-100 dark:bg-amber-500/15 rounded-full flex items-center justify-center mx-auto mb-4">
                                <ShieldAlert className="w-8 h-8 text-amber-600" />
                            </div>

                            <h3 className="text-xl font-semibold text-gray-900 dark:text-white text-center mb-3">
                                {conflict.canOverride ? 'Address Already Registered' : "Can't Transfer This Property"}
                            </h3>

                            <p className="text-gray-600 dark:text-gray-300 text-center whitespace-pre-line mb-4">
                                {conflict.message}
                            </p>

                            {(conflict.existingDate || conflict.newDate) && (
                                <div className="mb-6 rounded-lg bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 divide-y divide-gray-200 dark:divide-white/10 text-sm">
                                    {conflict.existingDate && (
                                        <div className="flex items-center justify-between px-4 py-2.5">
                                            <span className="text-gray-500 dark:text-gray-400">Existing inspection</span>
                                            <span className="font-medium text-gray-900 dark:text-white">{formatConflictDate(conflict.existingDate)}</span>
                                        </div>
                                    )}
                                    {conflict.newDate && (
                                        <div className="flex items-center justify-between px-4 py-2.5">
                                            <span className="text-gray-500 dark:text-gray-400">Your inspection</span>
                                            <span className="font-medium text-gray-900 dark:text-white">{formatConflictDate(conflict.newDate)}</span>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="flex gap-3">
                                <Button
                                    variant="outline"
                                    onClick={() => setConflict(null)}
                                    disabled={isOverriding}
                                    className="flex-1"
                                >
                                    {conflict.canOverride ? 'Cancel' : 'Got it'}
                                </Button>
                                {conflict.canOverride && (
                                    <Button
                                        onClick={() => submitConfirm(true)}
                                        disabled={isOverriding}
                                        className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                                    >
                                        {isOverriding ? (
                                            <span className="flex items-center justify-center gap-2">
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                                Overriding...
                                            </span>
                                        ) : (
                                            'Yes, my buyers purchased this'
                                        )}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

const AddPropertyPageWrapper = () => {
    return (
        <Suspense fallback={
            <div className="flex h-screen items-center justify-center bg-gray-50 dark:bg-[#0f0f0f]">
                <div className="w-full max-w-md flex flex-col items-center gap-4 p-6">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-4 w-32" />
                </div>
            </div>
        }>
            <AddPropertyPage />
        </Suspense>
    );
};

export default AddPropertyPageWrapper;
