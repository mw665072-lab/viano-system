"use client"

import React, { useState, useEffect, useCallback, useRef } from "react"
import { fetchCurrentUser, formatPhone, formatUserRole, updateCurrentUser } from "@/lib/current-user"
import { fetchBillingStatus, fetchUserProcesses, fetchUserProperties } from "@/lib/dashboard-data"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { ArrowLeft, ChevronRight, Loader2, CheckCircle, XCircle, Mail, Smartphone } from "lucide-react"
import Image from "next/image"
import { authAPI, processAPI, propertyAPI, billingAPI, UserResponse, ProcessSummaryResponse, PropertyResponse, BillingStatusResponse, UpdateUserRequest, getCurrentUserId, SMS_CONSENT_TEXT, getFriendlyErrorMessage } from "@/lib/api"
import { messagesPausedNotice, usedProperties } from "@/lib/property-quota"
import { PlanLimitNotice } from "@/components/billing/plan-limit-notice"
import { CreditCard, ExternalLink, ShieldCheck, Zap, MessageSquare, AlertTriangle } from "lucide-react"
import { Input } from "@/components/ui/input"
import { OTPInput } from "@/components/ui/otp-input"
import { UpgradeModal } from "@/components/billing/upgrade-modal"
import { PhoneInput, Country, DEFAULT_COUNTRY, toE164, isValidPhone, parsePhone } from "@/components/ui/phone-input"
import { useSmsConsent } from "@/common/sms-consent/sms-consent-provider"
import { ProfileMoreMobile } from "@/common/mobile-shell/profile-more"

interface ProfileData {
  name: string;
  role: string;
  email: string;
  phone: string;
  avatar: string;
  emailVerified: boolean;
  phoneVerified: boolean;
}

interface AuditItem {
  name: string;
  type: string;
  date: string;
  status: string;
  initial: string;
  propertyId: string;
}

interface StatItem {
  label: string;
  value: string;
  trend: string | null;
  trendColor: string | null;
  indicator: string | null;
}

export default function ProfilePage() {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [billingStatus, setBillingStatus] = useState<BillingStatusResponse | null>(null);
  const [isBillingLoading, setIsBillingLoading] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [isCanceling, setIsCanceling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [profile, setProfile] = useState<ProfileData>({
    name: "",
    role: "",
    email: "",
    phone: "",
    avatar: "",
    emailVerified: false,
    phoneVerified: false,
  });

  // SMS consent is shared with the sidebar toggle via context so both stay in sync.
  const {
    consent: smsConsent,
    saving: smsConsentSaving,
    error: smsConsentError,
    toggleConsent: handleToggleSmsConsent,
    setConsentValue: setSmsConsentValue,
  } = useSmsConsent();

  const [audits, setAudits] = useState<AuditItem[]>([]);

  const [stats, setStats] = useState<StatItem[]>([
    { label: "TOTAL AUDITS", value: "0", trend: null, trendColor: null, indicator: null },
    { label: "COMPLETED", value: "0", trend: null, trendColor: null, indicator: "bg-green-500" },
    { label: "PENDING", value: "0", trend: null, trendColor: null, indicator: "bg-amber-400" },
    { label: "IN PROGRESS", value: "0", trend: null, trendColor: null, indicator: "bg-blue-500" },
  ]);

  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [allAudits, setAllAudits] = useState<AuditItem[]>([]);
  const [imageError, setImageError] = useState(false);

  // Edit profile modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    first_name: '',
    last_name: '',
    mobile_number: '',
  });
  const [editCountry, setEditCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // OTP verification modal state
  const [otpModal, setOtpModal] = useState<{
    open: boolean;
    type: 'email' | 'phone' | 'phone_update' | null;
    otp: string;
    isSending: boolean;
    isVerifying: boolean;
    error: string | null;
    resent: boolean;
    resendTimer: number;
  }>({
    open: false,
    type: null,
    otp: '',
    isSending: false,
    isVerifying: false,
    error: null,
    resent: false,
    resendTimer: 0,
  });

  // Phone update OTP state
  const [phoneUpdateOtpModal, setPhoneUpdateOtpModal] = useState<{
    open: boolean;
    otp: string;
    isSending: boolean;
    isVerifying: boolean;
    error: string | null;
    resent: boolean;
    resendTimer: number;
    newPhone: string;
  }>({
    open: false,
    otp: '',
    isSending: false,
    isVerifying: false,
    error: null,
    resent: false,
    resendTimer: 0,
    newPhone: '',
  });

  useEffect(() => {
    let live = true;
    const fetchData = async () => {
      try {
        setIsLoading(true);
        setError(null);

        // Get user ID from localStorage
        const userId = getCurrentUserId();
        if (!userId) {
          setError('User not logged in. Please login first.');
          setIsLoading(false);
          return;
        }

        // One request per endpoint, in parallel. A request already in flight (the sidebar's user
        // read, StrictMode's second effect run) is joined instead of sent again.
        const [userData, processesData, propertiesData, billingData]: [
          UserResponse, ProcessSummaryResponse[], PropertyResponse[], BillingStatusResponse | null,
        ] = await Promise.all([
          fetchCurrentUser(true),
          fetchUserProcesses().catch(() => {
            if (live) console.log('No processes found or error fetching processes');
            return [];
          }),
          fetchUserProperties().catch(() => {
            if (live) console.log('No properties found or error fetching properties');
            return [];
          }),
          fetchBillingStatus().catch((e: unknown) => {
            if (live) console.log('Error fetching billing status:', e);
            return null;
          }),
        ]);
        if (!live) return;

        setProfile({
          name: `${userData.first_name || ''} ${userData.last_name || ''}`.trim() || 'User',
          role: formatUserRole(userData.role),
          email: userData.email || '',
          phone: userData.mobile_number || 'Not provided',
          avatar: '',
          emailVerified: userData.email_verified || false,
          phoneVerified: userData.phone_verified || false,
        });

        // Pre-fill edit form
        setEditForm({
          first_name: userData.first_name || '',
          last_name: userData.last_name || '',
          mobile_number: userData.mobile_number || '',
        });

        // Create a map of property_id to the MOST RECENT process record
        const latestProcessMap = new Map<string, ProcessSummaryResponse>();
        processesData.forEach(proc => {
          const existing = latestProcessMap.get(proc.property_id);
          if (!existing || (proc.process_start && existing.process_start && new Date(proc.process_start) > new Date(existing.process_start))) {
            latestProcessMap.set(proc.property_id, proc);
          }
        });

        // Transform ALL properties to audit format (ensures count matches Total Properties)
        const transformedAudits: AuditItem[] = propertiesData.map((prop) => {
          const process = latestProcessMap.get(prop.property_id);
          return {
            name: prop.property_name || 'Property',
            type: '4 Point Evaluation',
            date: process?.process_start
              ? new Date(process.process_start).toLocaleDateString('en-US')
              : 'N/A',
            status: process?.status || 'pending',
            initial: (prop.property_name || 'P').charAt(0).toUpperCase(),
            propertyId: prop.property_id,
          };
        });

        setAllAudits(transformedAudits);
        setAudits(transformedAudits.slice(0, 5));

        // 4. Calculate Stats from properties using the LATEST process for each
        const propertyStatuses = propertiesData.map(prop => {
          const process = latestProcessMap.get(prop.property_id);
          return process?.status?.toLowerCase() || 'pending';
        });

        const completedCount = propertyStatuses.filter(s => s === 'completed').length;
        const pendingCount = propertyStatuses.filter(s => s === 'pending').length;
        const inProgressCount = propertyStatuses.filter(s =>
          ['started', 'downloading', 'generating_messages', 'storing_messages', 'in_progress', 'processing', 'paused'].includes(s)
        ).length;

        setStats([
          { label: "TOTAL PROPERTIES", value: String(propertiesData.length), trend: null, trendColor: null, indicator: null },
          { label: "COMPLETED", value: String(completedCount), trend: null, trendColor: null, indicator: "bg-green-500" },
          { label: "PENDING", value: String(pendingCount), trend: null, trendColor: null, indicator: "bg-amber-400" },
          { label: "PROCESSING", value: String(inProgressCount), trend: null, trendColor: null, indicator: "bg-blue-500" },
        ]);

        if (billingData) setBillingStatus(billingData);

      } catch (err) {
        if (!live) return;
        console.error("Failed to fetch data from API:", err);
        setError(getFriendlyErrorMessage(err, 'Failed to load profile data'));
      } finally {
        if (live) setIsLoading(false);
      }
    };

    fetchData();
    return () => { live = false; };
  }, []);

  // Use ref to track if there are active audits (avoids stale closure)
  const hasActiveAuditRef = React.useRef(false);

  // All statuses that indicate an active/in-progress audit (not completed or failed)
  const ACTIVE_STATUSES = ['pending', 'started', 'downloading', 'generating_messages', 'storing_messages', 'in_progress', 'processing'];

  // Update the ref whenever audits change
  useEffect(() => {
    const hasActive = audits.some(a =>
      a.status &&
      ACTIVE_STATUSES.includes(a.status)
    );
    hasActiveAuditRef.current = hasActive;
    console.log('Profile: Active audit check:', hasActive, 'statuses:', audits.map(a => a.status));
  }, [audits]);

  // Fetch function to refresh profile data
  const refreshProfileData = useCallback(async () => {
    const userId = getCurrentUserId();
    if (!userId) return;

    console.log('Profile Polling: Active audit detected, fetching fresh data...');

    try {
      // Fetch fresh processes data
      const processesData = await processAPI.getUserProcesses();
      const propertiesData = await propertyAPI.getUserProperties();

      // Create a map of property_id to the MOST RECENT process record
      const latestProcessMap = new Map<string, ProcessSummaryResponse>();
      processesData.forEach(proc => {
        const existing = latestProcessMap.get(proc.property_id);
        if (!existing || (proc.process_start && existing.process_start && new Date(proc.process_start) > new Date(existing.process_start))) {
          latestProcessMap.set(proc.property_id, proc);
        }
      });

      // Update audits based on properties (ensures consistency)
      const transformedAudits = propertiesData.map((prop) => {
        const process = latestProcessMap.get(prop.property_id);
        return {
          name: prop.property_name || 'Property',
          type: '4 Point Evaluation',
          date: process?.process_start
            ? new Date(process.process_start).toLocaleDateString('en-US')
            : 'N/A',
          status: process?.status || 'pending',
          initial: (prop.property_name || 'P').charAt(0).toUpperCase(),
          propertyId: prop.property_id,
        };
      });

      setAllAudits(transformedAudits);
      setAudits(transformedAudits.slice(0, 5));

      // Update stats based on properties using the LATEST process for each
      const propertyStatuses = propertiesData.map(prop => {
        const process = latestProcessMap.get(prop.property_id);
        return process?.status?.toLowerCase() || 'pending';
      });

      const completedCount = propertyStatuses.filter(s => s === 'completed').length;
      const pendingCount = propertyStatuses.filter(s => s === 'pending').length;
      const inProgressCount = propertyStatuses.filter(s =>
        ['started', 'downloading', 'generating_messages', 'storing_messages', 'in_progress', 'processing', 'paused'].includes(s)
      ).length;

      setStats([
        { label: "TOTAL PROPERTIES", value: String(propertiesData.length), trend: null, trendColor: null, indicator: null },
        { label: "COMPLETED", value: String(completedCount), trend: null, trendColor: null, indicator: "bg-green-500" },
        { label: "PENDING", value: String(pendingCount), trend: null, trendColor: null, indicator: "bg-amber-400" },
        { label: "PROCESSING", value: String(inProgressCount), trend: null, trendColor: null, indicator: "bg-blue-500" },
      ]);
    } catch (err) {
      console.error('Profile Polling: Error refreshing data', err);
    }
  }, []);

  // /profile#billing (e.g. from a disabled "Add New Property"): scroll to billing once it renders.
  useEffect(() => {
    if (!isLoading && window.location.hash === '#billing') {
      document.getElementById('billing')?.scrollIntoView({ block: 'start' });
    }
  }, [isLoading]);

  // Always running polling - checks ref for active audits
  useEffect(() => {
    const pollInterval = setInterval(async () => {
      // Check ref (not stale closure) for active audits
      if (hasActiveAuditRef.current) {
        await refreshProfileData();
      }
    }, 30000); // 30 seconds - only polls when there are active processes

    return () => clearInterval(pollInterval);
  }, [refreshProfileData]);

  const handleUpgrade = () => setUpgradeOpen(true);

  const handleManageBilling = async () => {
    const userId = getCurrentUserId();
    if (!userId) return;

    setIsBillingLoading(true);
    try {
      const { portal_url } = await billingAPI.getPortalLink();
      window.location.href = portal_url;
    } catch (err) {
      console.error('Failed to get portal link:', err);
      alert('Failed to open billing portal. Please try again.');
    } finally {
      setIsBillingLoading(false);
    }
  };

  const handleCancelSubscription = async () => {
    setIsCanceling(true);
    setCancelError(null);
    try {
      await billingAPI.cancel();
      // Refresh billing status so the "cancelling" banners/labels reflect the change.
      await billingAPI.getStatus().then(setBillingStatus).catch(() => {});
      setCancelModalOpen(false);
    } catch (err) {
      setCancelError(getFriendlyErrorMessage(err, "We couldn't cancel your subscription. Please try again."));
    } finally {
      setIsCanceling(false);
    }
  };

  const handleOpenEditModal = () => {
    setSaveError(null);
    // Split the stored number back into a country code + national number so the
    // selector and input pre-fill correctly (defaults to US for unknown formats).
    const storedPhone = profile.phone === 'Not provided' ? '' : profile.phone;
    const { country, national } = parsePhone(storedPhone);
    setEditCountry(country);
    setEditForm(prev => ({ ...prev, mobile_number: national }));
    setIsEditModalOpen(true);
  };

  const handleCloseEditModal = () => {
    setIsEditModalOpen(false);
    setSaveError(null);
  };

  const handleEditFormChange = (field: keyof typeof editForm, value: string) => {
    setEditForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    setSaveError(null);

    try {
      // Normalize both numbers to E.164 so the comparison ignores formatting/country-code noise.
      const originalPhone = profile.phone === 'Not provided' ? '' : profile.phone;
      const { country: originalCountry, national: originalNational } = parsePhone(originalPhone);
      const originalFull = originalPhone ? toE164(originalCountry.dialCode, originalNational) : '';
      const newFull = editForm.mobile_number.trim()
        ? toE164(editCountry.dialCode, editForm.mobile_number)
        : '';
      const phoneChanged = newFull !== originalFull;

      if (phoneChanged && newFull) {
        if (!isValidPhone(editCountry, editForm.mobile_number)) {
          setSaveError(
            editCountry.dialCode === '+1'
              ? 'Please enter a valid 10-digit mobile number (including area code).'
              : 'Please enter a valid mobile number for the selected country.'
          );
          setIsSaving(false);
          return;
        }

        // Close edit modal and open phone update OTP flow
        setIsEditModalOpen(false);
        setPhoneUpdateOtpModal({
          open: true,
          otp: '',
          isSending: true,
          isVerifying: false,
          error: null,
          resent: false,
          resendTimer: 0,
          newPhone: newFull,
        });

        // Request OTP for phone update
        try {
          await authAPI.requestPhoneUpdateOTP({ new_phone: newFull, otp: '' });
          setPhoneUpdateOtpModal(prev => ({
            ...prev,
            isSending: false,
            resendTimer: 60,
          }));
        } catch (err) {
          setPhoneUpdateOtpModal(prev => ({
            ...prev,
            isSending: false,
            error: getFriendlyErrorMessage(err, 'Failed to send verification code'),
          }));
        }
        setIsSaving(false);
        return;
      }

      // Build payload with only non-empty values (name changes only)
      const payload: UpdateUserRequest = {};
      if (editForm.first_name.trim()) payload.first_name = editForm.first_name.trim();
      if (editForm.last_name.trim()) payload.last_name = editForm.last_name.trim();

      const updatedUser = await authAPI.updateUser(payload);

      // Update local profile state
      setProfile(prev => ({
        ...prev,
        name: `${updatedUser.first_name || ''} ${updatedUser.last_name || ''}`.trim() || 'User',
      }));

      // Update localStorage name
      if (typeof window !== 'undefined') {
        localStorage.setItem('userName', `${updatedUser.first_name || ''} ${updatedUser.last_name || ''}`.trim());
      }
      updateCurrentUser(user => ({ ...user, first_name: updatedUser.first_name, last_name: updatedUser.last_name }));

      setIsEditModalOpen(false);
    } catch (err) {
      console.error('Failed to update profile:', err);
      setSaveError(getFriendlyErrorMessage(err, 'Failed to update profile'));
    } finally {
      setIsSaving(false);
    }
  };

  // Phone update OTP resend timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (phoneUpdateOtpModal.resendTimer > 0) {
      interval = setInterval(() => {
        setPhoneUpdateOtpModal(prev => ({ ...prev, resendTimer: prev.resendTimer - 1 }));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [phoneUpdateOtpModal.resendTimer]);

  const closePhoneUpdateOtpModal = () => {
    setPhoneUpdateOtpModal({
      open: false,
      otp: '',
      isSending: false,
      isVerifying: false,
      error: null,
      resent: false,
      resendTimer: 0,
      newPhone: '',
    });
  };

  const handleResendPhoneUpdateOtp = async () => {
    if (phoneUpdateOtpModal.resendTimer > 0) return;

    setPhoneUpdateOtpModal(prev => ({ ...prev, isSending: true, error: null, resent: false }));

    try {
      await authAPI.requestPhoneUpdateOTP({ new_phone: phoneUpdateOtpModal.newPhone, otp: '' });
      setPhoneUpdateOtpModal(prev => ({
        ...prev,
        isSending: false,
        resent: true,
        resendTimer: 60,
      }));
    } catch (err) {
      setPhoneUpdateOtpModal(prev => ({
        ...prev,
        isSending: false,
        error: getFriendlyErrorMessage(err, 'Failed to resend verification code'),
      }));
    }
  };

  const handleConfirmPhoneUpdate = async () => {
    if (phoneUpdateOtpModal.otp.length !== 6) return;

    // Capture whether the agent had already opted in before the number changes.
    const hadConsent = smsConsent;

    setPhoneUpdateOtpModal(prev => ({ ...prev, isVerifying: true, error: null }));

    try {
      const result = await authAPI.confirmPhoneUpdate({
        new_phone: phoneUpdateOtpModal.newPhone,
        otp: phoneUpdateOtpModal.otp,
      });

      // Update profile with new phone
      setProfile(prev => ({
        ...prev,
        name: `${result.user.first_name || ''} ${result.user.last_name || ''}`.trim() || 'User',
        phone: result.user.mobile_number || 'Not provided',
        phoneVerified: result.user.phone_verified || false,
      }));

      // Update localStorage name
      if (typeof window !== 'undefined') {
        localStorage.setItem('userName', `${result.user.first_name || ''} ${result.user.last_name || ''}`.trim());
      }
      updateCurrentUser(() => result.user);

      // If the agent had already consented, re-affirm consent for the new number. An
      // affirmative re-consent also clears any prior Twilio STOP, so alerts resume on the
      // new number. We never auto-opt-in here — only carry an existing opt-in forward.
      if (hadConsent) {
        try {
          const consentRes = await authAPI.setSmsConsent({ consent: true, consent_text: SMS_CONSENT_TEXT });
          setSmsConsentValue(consentRes.sms_consent);
        } catch (consentErr) {
          console.error('Failed to re-affirm SMS consent after phone update:', consentErr);
        }
      }

      closePhoneUpdateOtpModal();
    } catch (err) {
      setPhoneUpdateOtpModal(prev => ({
        ...prev,
        isVerifying: false,
        error: getFriendlyErrorMessage(err, 'Failed to update phone number'),
      }));
    }
  };

  // --- OTP Verification Logic ---

  // Resend countdown timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (otpModal.resendTimer > 0) {
      interval = setInterval(() => {
        setOtpModal(prev => ({ ...prev, resendTimer: prev.resendTimer - 1 }));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [otpModal.resendTimer]);

  const openOtpModal = async (type: 'email' | 'phone') => {
    setOtpModal({
      open: true,
      type,
      otp: '',
      isSending: true,
      isVerifying: false,
      error: null,
      resent: false,
      resendTimer: 0,
    });

    try {
      if (type === 'email') {
        await authAPI.sendEmailOTP();
      } else {
        await authAPI.sendPhoneOTP();
      }
      setOtpModal(prev => ({
        ...prev,
        isSending: false,
        resendTimer: 60,
      }));
    } catch (err) {
      setOtpModal(prev => ({
        ...prev,
        isSending: false,
        error: getFriendlyErrorMessage(err, `Failed to send ${type} verification code`),
      }));
    }
  };

  const closeOtpModal = () => {
    setOtpModal({
      open: false,
      type: null,
      otp: '',
      isSending: false,
      isVerifying: false,
      error: null,
      resent: false,
      resendTimer: 0,
    });
  };

  const handleResendOtp = async () => {
    if (otpModal.resendTimer > 0 || !otpModal.type) return;

    setOtpModal(prev => ({ ...prev, isSending: true, error: null, resent: false }));

    try {
      if (otpModal.type === 'email') {
        await authAPI.sendEmailOTP();
      } else {
        await authAPI.sendPhoneOTP();
      }
      setOtpModal(prev => ({
        ...prev,
        isSending: false,
        resent: true,
        resendTimer: 60,
      }));
    } catch (err) {
      setOtpModal(prev => ({
        ...prev,
        isSending: false,
        error: getFriendlyErrorMessage(err, 'Failed to resend code'),
      }));
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpModal.type || otpModal.otp.length !== 6) return;

    setOtpModal(prev => ({ ...prev, isVerifying: true, error: null }));

    try {
      if (otpModal.type === 'email') {
        const result = await authAPI.verifyEmailOTP({ code: otpModal.otp });
        if (result.email_verified) {
          setProfile(prev => ({ ...prev, emailVerified: true }));
          updateCurrentUser(user => ({ ...user, email_verified: true }));
          closeOtpModal();
        } else {
          setOtpModal(prev => ({
            ...prev,
            isVerifying: false,
            error: getFriendlyErrorMessage(result.message, 'Invalid verification code'),
          }));
        }
      } else {
        const result = await authAPI.verifyPhoneOTP({ code: otpModal.otp });
        if (result.phone_verified) {
          setProfile(prev => ({ ...prev, phoneVerified: true }));
          updateCurrentUser(user => ({ ...user, phone_verified: true }));
          closeOtpModal();
        } else {
          setOtpModal(prev => ({
            ...prev,
            isVerifying: false,
            error: getFriendlyErrorMessage(result.message, 'Invalid verification code'),
          }));
        }
      }
    } catch (err) {
      setOtpModal(prev => ({
        ...prev,
        isVerifying: false,
        error: getFriendlyErrorMessage(err, 'Verification failed'),
      }));
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-full">
        <div className="px-4 sm:px-6 lg:px-10 pb-8">
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Left Column */}
            <div className="flex-1 flex flex-col gap-6">
              {/* Profile Info Container */}
              <Card className="p-5 md:p-8 rounded-3xl">
                <div className="flex flex-col sm:flex-row gap-6">
                  {/* Avatar */}
                  <div className="flex-shrink-0 mx-auto sm:mx-0">
                    <Skeleton className="w-24 h-24 sm:w-28 sm:h-28 md:w-32 md:h-32 rounded-full" />
                  </div>
                  {/* Info */}
                  <div className="flex-1 flex flex-col items-center sm:items-start gap-2">
                    <Skeleton className="h-8 w-48" />
                    <Skeleton className="h-4 w-56" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 mt-6 w-full">
                      <div className="space-y-2">
                        <Skeleton className="h-3 w-16" />
                        <Skeleton className="h-4 w-40" />
                      </div>
                      <div className="space-y-2">
                        <Skeleton className="h-3 w-16" />
                        <Skeleton className="h-4 w-32" />
                      </div>
                    </div>
                    <Skeleton className="h-11 w-36 rounded-xl mt-6" />
                  </div>
                </div>
              </Card>

              {/* Audit History Container */}
              <Card className="p-5 md:p-8 rounded-3xl">
                <div className="flex items-center justify-between mb-6">
                  <Skeleton className="h-6 w-40" />
                  <Skeleton className="h-9 w-28 rounded-full" />
                </div>
                <div className="space-y-4">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="flex items-center gap-4 p-4 rounded-2xl border border-gray-100 dark:border-white/10">
                      <Skeleton className="flex-shrink-0 w-12 h-12 rounded-xl" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-44" />
                        <Skeleton className="h-3 w-28" />
                        <Skeleton className="h-3 w-20" />
                      </div>
                      <Skeleton className="h-6 w-20 rounded-full" />
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Right Column */}
            <div className="w-full lg:w-[326px] flex flex-col gap-6">
              {/* Quick Stats Container */}
              <Card className="p-6 rounded-3xl">
                <Skeleton className="h-6 w-32 mb-6" />
                <div className="space-y-6">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="space-y-2">
                      <Skeleton className="h-3 w-24" />
                      <div className="flex items-center justify-between gap-4">
                        <Skeleton className="h-8 w-12" />
                        <Skeleton className="h-1.5 flex-1 max-w-[140px] rounded-full" />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Subscription Container */}
              <Card className="p-6 rounded-3xl">
                <div className="flex items-center justify-between mb-6">
                  <Skeleton className="h-6 w-28" />
                  <Skeleton className="h-5 w-5 rounded-md" />
                </div>
                <div className="space-y-4">
                  <Skeleton className="h-20 w-full rounded-2xl" />
                  <Skeleton className="h-11 w-full rounded-full" />
                </div>
              </Card>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-full bg-background flex items-center justify-center">
        <div className="bg-red-50 border border-red-200 rounded-2xl p-8 max-w-md text-center">
          <p className="text-red-700 font-medium mb-4">{error}</p>
          <Button
            onClick={() => window.location.href = '/login'}
          >
            Go to Login
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full">
      {/* Main Content Area */}
      <div className="relative">
        {/* Content */}
        <div className="relative z-10">
          {/* Header removed to avoid duplication with Layout header */}

          {/* Main Grid Layout */}
          <div className="px-4 sm:px-6 lg:px-10 pb-8">
            <div className="flex flex-col lg:flex-row gap-6">
              {/* Left Column */}
              <div className="flex-1 flex flex-col gap-6">
                {/* Profile Info Container */}
                <Card className="p-5 md:p-8 rounded-3xl">
                  <div className="flex flex-col sm:flex-row gap-6">
                    {/* Profile Image */}
                    <div className="relative flex-shrink-0 mx-auto sm:mx-0">
                      <div className="w-24 h-24 sm:w-28 sm:h-28 md:w-32 md:h-32 rounded-full overflow-hidden bg-gray-200">
                        {profile.avatar && !imageError ? (
                          <Image
                            src={profile.avatar}
                            alt="Profile"
                            width={128}
                            height={128}
                            className="w-full h-full object-cover"
                            onError={() => setImageError(true)}
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-amber-200 to-amber-400 flex items-center justify-center text-3xl font-bold text-white">
                            {profile.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'U'}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Info Section */}
                    <div className="flex-1 text-center sm:text-left">
                      <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">{profile.name}</h2>
                      {profile.role && <p className="text-gray-500 dark:text-gray-400 mt-1">{profile.role}</p>}

                      {/* Contact Grid */}
                      {/* Email and phone each get a full row until there's room for both side by side,
                          so a long email wraps at "@" instead of mid-word. */}
                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 xl:gap-6 mt-6">
                        <div>
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">EMAIL</p>
                            {profile.emailVerified ? (
                              <span className="flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                                <CheckCircle size={12} />
                                Verified
                              </span>
                            ) : (
                              <button
                                onClick={() => openOtpModal('email')}
                                className="flex items-center gap-1 text-xs text-primary font-medium hover:underline"
                              >
                                <Mail size={12} />
                                Verify
                              </button>
                            )}
                          </div>
                          <p className="text-sm text-gray-900 dark:text-white mt-1 [overflow-wrap:anywhere]">
                            {profile.email.includes('@') ? <>{profile.email.slice(0, profile.email.indexOf('@'))}<wbr />{profile.email.slice(profile.email.indexOf('@'))}</> : profile.email}
                          </p>
                        </div>
                        <div>
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">PHONE</p>
                            {profile.phoneVerified ? (
                              <span className="flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                                <CheckCircle size={12} />
                                Verified
                              </span>
                            ) : (
                              <button
                                onClick={() => openOtpModal('phone')}
                                className="flex items-center gap-1 text-xs text-primary font-medium hover:underline"
                              >
                                <Smartphone size={12} />
                                Verify
                              </button>
                            )}
                          </div>
                          <p className="text-sm text-gray-900 dark:text-white mt-1">{formatPhone(profile.phone) || profile.phone}</p>
                        </div>
                      </div>

                      {/* Action button */}
                      <div className="flex flex-wrap gap-3 mt-6 justify-center sm:justify-start">
                        <Button
                          onClick={handleOpenEditModal}
                          className="rounded-xl h-11 px-6 font-semibold"
                        >
                          Edit Profile
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* SMS Alerts (TCPA consent) Container */}
                <Card className="p-5 md:p-8 rounded-3xl">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                        <MessageSquare className="w-5 h-5 text-primary" />
                      </div>
                      <div>
                        <h2 className="text-xl font-bold text-gray-900 dark:text-white">Text Alerts</h2>
                        <p className="text-sm mt-0.5 font-medium">
                          {smsConsent ? (
                            <span className="text-green-600 dark:text-green-400">
                              On — you&apos;ll receive automated property alerts by text.
                            </span>
                          ) : (
                            <span className="text-gray-500 dark:text-gray-400">
                              Off — turn on to receive automated property alerts by text.
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Toggle */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={smsConsent}
                      aria-label="Receive automated property-alert text messages"
                      onClick={handleToggleSmsConsent}
                      disabled={smsConsentSaving}
                      className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#E8730A]/40 disabled:opacity-60 disabled:cursor-not-allowed ${
                        smsConsent ? 'bg-primary' : 'bg-gray-300 dark:bg-white/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          smsConsent ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {smsConsentError && (
                    <div className="mt-4 p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-sm text-red-700 dark:text-red-400 flex items-center gap-2">
                      <XCircle size={16} className="flex-shrink-0" />
                      {smsConsentError}
                    </div>
                  )}

                  <p className="mt-4 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                    {SMS_CONSENT_TEXT}
                  </p>
                </Card>

                {/* Audit History Container */}
                <Card className="p-5 md:p-8 rounded-3xl">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-white">Audit History</h2>
                    <button
                      onClick={() => setIsAuditModalOpen(true)}
                      className="flex items-center gap-2 px-4 py-2 border border-gray-200 dark:border-white/10 rounded-full text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                    >
                      View All
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {audits.length === 0 ? (
                    <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                      <p>No audit history yet.</p>
                      <p className="text-sm mt-1">Your completed audits will appear here.</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {audits.map((audit, index) => {
                        const isPending = ['pending', 'started', 'downloading', 'generating_messages', 'storing_messages', 'in_progress', 'processing', 'paused'].includes(audit.status?.toLowerCase())
                        return (
                          <div
                            key={index}
                            className={`flex items-center gap-4 p-4 rounded-2xl border ${isPending ? 'bg-amber-50/60 dark:bg-amber-500/15 border-amber-100' : 'bg-white dark:bg-white/5 border-gray-100 dark:border-white/10'}`}
                          >
                            <div className="flex-shrink-0 w-12 h-12 bg-gray-100 dark:bg-white/10 rounded-xl flex items-center justify-center">
                              <span className="text-lg font-bold text-gray-600 dark:text-gray-300">{audit.initial}</span>
                            </div>

                            <div className="flex-1 min-w-0">
                              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{audit.name}</h3>
                              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{audit.type}</p>
                              <p className="text-xs text-gray-400 mt-0.5">{audit.date}</p>
                            </div>

                            <StatusBadge status={audit.status} className="text-xs capitalize rounded-full px-3 py-1" />
                          </div>
                        )
                      })}
                    </div>
                  )}
                </Card>
              </div>

              {/* Right Column */}
              <div className="w-full lg:w-[326px] flex flex-col gap-6">
                {/* Quick Stats Container */}
                <Card className="p-6 rounded-3xl">
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-6">Quick Stats</h2>

                  <div className="space-y-6">
                    {stats.map((stat, index) => {
                      const total = parseInt(stats[0]?.value || '0', 10) || 0;
                      const val = parseInt(stat.value, 10) || 0;
                      const pct = total > 0 ? Math.min(100, Math.round((val / total) * 100)) : 0;
                      return (
                        <div key={index}>
                          <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">{stat.label}</p>
                          <div className="flex items-center justify-between gap-4 mt-1">
                            <p className="text-3xl font-bold text-gray-900 dark:text-white">{stat.value}</p>
                            {stat.indicator ? (
                              <div className="flex-1 max-w-[140px] h-1.5 bg-gray-100 dark:bg-white/10 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${stat.indicator} transition-all duration-500`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            ) : stat.trend ? (
                              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full bg-green-50 ${stat.trendColor || 'text-green-600'}`}>
                                {stat.trend} ↗
                              </span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>

                {/* Subscription & Billing Container */}
                <Card id="billing" className="p-6 rounded-3xl scroll-mt-4">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-white">Subscription</h2>
                    <CreditCard className="w-5 h-5 text-gray-400" />
                  </div>

                  {billingStatus?.funding_source === 'brokerage' && <div className="mb-4 rounded-xl border border-orange-300 p-4"><p className="font-semibold">Covered by {billingStatus.brokerage_name || 'your brokerage'}</p><p>Your company provides paid features and an allocation of {billingStatus.property_limit} properties. Contact your administrator for allocation changes.</p>{billingStatus.has_subscription && <p className="mt-2">Your existing individual subscription has not been cancelled. Review it below to avoid paying for access you no longer need.</p>}</div>}
                  {(() => {
                    // Shown only while messages are paused (paused_count > 0), worded from paused_reason.
                    const paused = messagesPausedNotice(billingStatus);
                    return paused && (
                      <PlanLimitNotice
                        className="mb-4"
                        action={paused.action}
                        title={paused.title}
                        message={paused.message}
                        buttonLabel={paused.buttonLabel}
                        onPlanChanged={() => billingAPI.getStatus().then(setBillingStatus).catch(() => {})}
                      />
                    );
                  })()}
                  {billingStatus?.funding_source === 'brokerage' && !billingStatus.has_subscription ? null : billingStatus?.has_subscription ? (
                    <div className="space-y-4">
                      {(() => {
                        const sub = billingStatus.subscription;
                        const isPastDue = sub?.status === 'past_due' || sub?.billing_hold === 'past_due';
                        const isCanceling = !!sub?.cancel_at_period_end;
                        const periodEnd = sub?.current_period_end
                          ? new Date(sub.current_period_end).toLocaleDateString()
                          : null;
                        return (
                          <>
                            {isPastDue && (
                              <div className="flex items-start gap-3 p-4 bg-red-50 dark:bg-red-500/10 rounded-2xl border border-red-100 dark:border-red-500/30">
                                <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                                <div>
                                  <p className="text-sm font-bold text-red-700 dark:text-red-400">Payment failed</p>
                                  <p className="mt-0.5 text-xs text-red-600/90 dark:text-red-400/80 leading-relaxed">
                                    Update your payment method to clear the outstanding invoice. You can&apos;t
                                    add properties until it&apos;s resolved.
                                  </p>
                                </div>
                              </div>
                            )}

                            {isCanceling && !isPastDue && (
                              <div className="flex items-start gap-3 p-4 bg-amber-50 dark:bg-amber-500/10 rounded-2xl border border-amber-100 dark:border-amber-500/30">
                                <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                                <div>
                                  <p className="text-sm font-bold text-amber-800 dark:text-amber-300">
                                    Plan cancels{periodEnd ? ` on ${periodEnd}` : ' at period end'}
                                  </p>
                                  <p className="mt-0.5 text-xs text-amber-700/90 dark:text-amber-300/80 leading-relaxed">
                                    You keep access until then. Resubscribe to keep sending messages after
                                    this date.
                                  </p>
                                </div>
                              </div>
                            )}

                          </>
                        );
                      })()}

                      <div className={`flex items-center justify-between p-4 rounded-2xl border ${
                        billingStatus.subscription?.cancel_at_period_end
                          ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-100 dark:border-amber-500/30'
                          : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-100 dark:border-emerald-500/30'
                      }`}>
                        <div>
                          <p className={`text-xs font-bold uppercase tracking-wider ${
                            billingStatus.subscription?.cancel_at_period_end
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}>
                            {billingStatus.subscription?.cancel_at_period_end ? 'Cancelling' : 'Active Plan'}
                          </p>
                          <p className={`text-lg font-bold mt-1 ${
                            billingStatus.subscription?.cancel_at_period_end
                              ? 'text-amber-900 dark:text-amber-300'
                              : 'text-emerald-900 dark:text-emerald-300'
                          }`}>
                            {billingStatus?.plan_name || 'Core Plan'}
                            {billingStatus?.monthly_cost != null ? ` · $${billingStatus.monthly_cost}/mo` : ''}
                          </p>
                        </div>
                        <ShieldCheck className={`w-8 h-8 ${
                          billingStatus.subscription?.cancel_at_period_end ? 'text-amber-500' : 'text-emerald-500'
                        }`} />
                      </div>

                      <div className="space-y-3 px-1">
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-500 dark:text-gray-400">Properties</span>
                          <span className="font-semibold text-gray-900 dark:text-white">
                            {usedProperties(billingStatus)} of {billingStatus.property_limit} used
                          </span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-500 dark:text-gray-400">Status</span>
                          <span className="font-semibold capitalize text-gray-900 dark:text-white">
                            {billingStatus.subscription?.status}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-500 dark:text-gray-400">
                            {billingStatus.subscription?.cancel_at_period_end ? 'Access until' : 'Next Invoice'}
                          </span>
                          <span className="font-semibold text-gray-900 dark:text-white">
                            {billingStatus.subscription?.current_period_end
                              ? new Date(billingStatus.subscription.current_period_end).toLocaleDateString()
                              : 'N/A'}
                          </span>
                        </div>
                      </div>

                      <Button
                        onClick={() => setUpgradeOpen(true)}
                        className="w-full rounded-full h-11 font-bold"
                      >
                        Change plan
                      </Button>

                      <Button
                        onClick={handleManageBilling}
                        disabled={isBillingLoading}
                        variant="outline"
                        className="w-full rounded-full h-11 flex items-center gap-2 group"
                      >
                        {isBillingLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            Manage Billing
                            <ExternalLink className="w-4 h-4 text-gray-400 group-hover:text-gray-600 dark:text-gray-300" />
                          </>
                        )}
                      </Button>

                      {!billingStatus.subscription?.cancel_at_period_end && (
                        <button
                          onClick={() => { setCancelError(null); setCancelModalOpen(true); }}
                          className="w-full text-center text-xs font-semibold text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 transition-colors py-1"
                        >
                          Cancel subscription
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="p-4 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/10">
                        <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Free Plan</p>
                        {billingStatus && (
                          <p className="text-sm font-semibold text-gray-900 dark:text-white mt-2">
                            {usedProperties(billingStatus)} of {billingStatus.property_limit} properties used
                          </p>
                        )}
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-300 mt-2">
                          Upgrade to Core to unlock unlimited properties and advanced features.
                        </p>
                      </div>

                      <div className="space-y-4 pt-2">
                        <div className="flex items-start gap-3 text-sm text-gray-600 dark:text-gray-300">
                          <Zap className="w-4 h-4 text-amber-500 mt-0.5" />
                          <span>Unlimited properties analyze</span>
                        </div>
                        <div className="flex items-start gap-3 text-sm text-gray-600 dark:text-gray-300">
                          <Zap className="w-4 h-4 text-amber-500 mt-0.5" />
                          <span>Personalized negotiation messages</span>
                        </div>
                        <div className="flex items-start gap-3 text-sm text-gray-600 dark:text-gray-300">
                          <Zap className="w-4 h-4 text-amber-500 mt-0.5" />
                          <span>Priority AI processing</span>
                        </div>
                      </div>

                      <Button
                        onClick={handleUpgrade}
                        className="w-full rounded-full h-11 font-bold shadow-md mt-2"
                      >
                        View Plans
                      </Button>
                    </div>
                  )}
                </Card>


              </div>
            </div>
            <ProfileMoreMobile />
          </div>
        </div>
      </div>

      <UpgradeModal
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        onChanged={() => billingAPI.getStatus().then(setBillingStatus).catch(() => {})}
      />

      {/* Cancel subscription confirmation */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={isCanceling ? undefined : () => setCancelModalOpen(false)}
          />
          <Card className="relative w-full max-w-md shadow-2xl overflow-hidden rounded-3xl">
            <div className="p-6 md:p-7">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-full bg-red-50 dark:bg-red-500/15 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-5 h-5 text-red-500" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white">Cancel subscription?</h2>
                  <p className="mt-1 text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                    Your {billingStatus?.plan_name || 'plan'} stays active until{' '}
                    <span className="font-semibold">
                      {billingStatus?.subscription?.current_period_end
                        ? new Date(billingStatus.subscription.current_period_end).toLocaleDateString()
                        : 'the end of the current period'}
                    </span>
                    . After that, messages scheduled beyond this date are paused and you&apos;ll return
                    to the free limit for new properties. You can resubscribe anytime to resume them.
                  </p>
                </div>
              </div>

              {cancelError && (
                <div className="mt-4 flex items-start gap-2.5 py-3 px-3.5 bg-red-50 dark:bg-red-500/10 rounded-xl border border-red-100 dark:border-red-500/30">
                  <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">{cancelError}</p>
                </div>
              )}

              <div className="mt-6 flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => setCancelModalOpen(false)}
                  disabled={isCanceling}
                  className="flex-1 rounded-full h-11 font-semibold"
                >
                  Keep plan
                </Button>
                <Button
                  onClick={handleCancelSubscription}
                  disabled={isCanceling}
                  className="flex-1 rounded-full h-11 font-bold bg-red-500 hover:bg-red-600 text-white"
                >
                  {isCanceling ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    'Cancel subscription'
                  )}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Edit Profile Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Overlay */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={handleCloseEditModal}
          />

          {/* Modal Content */}
          <Card className="relative w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-6 md:p-8 border-b border-gray-100 dark:border-white/10 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Edit Profile</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Update your personal information</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleCloseEditModal}
                className="rounded-full hover:bg-gray-100 dark:bg-white/10"
              >
                <ArrowLeft className="w-6 h-6 text-gray-400 rotate-90 sm:rotate-0" />
              </Button>
            </div>

            <div className="p-6 md:p-8 space-y-5">
              {saveError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
                  {saveError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">First Name</label>
                <Input
                  type="text"
                  value={editForm.first_name}
                  onChange={(e) => handleEditFormChange('first_name', e.target.value)}
                  placeholder="Enter first name"
                  className="h-11 rounded-xl border-gray-200 dark:border-white/10 focus:border-[#E8730A] focus:ring-[#E8730A]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Last Name</label>
                <Input
                  type="text"
                  value={editForm.last_name}
                  onChange={(e) => handleEditFormChange('last_name', e.target.value)}
                  placeholder="Enter last name"
                  className="h-11 rounded-xl border-gray-200 dark:border-white/10 focus:border-[#E8730A] focus:ring-[#E8730A]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Phone Number</label>
                <PhoneInput
                  country={editCountry}
                  onCountryChange={setEditCountry}
                  value={editForm.mobile_number}
                  onChange={(v) => handleEditFormChange('mobile_number', v)}
                  placeholder="Enter phone number"
                  className="h-11 rounded-xl"
                />
                <p className="mt-1.5 text-xs text-gray-400">
                  Changing your number will require a one-time verification code.
                </p>
              </div>
            </div>

            <div className="p-6 border-t border-gray-100 dark:border-white/10 bg-gray-50/50 dark:bg-white/5 flex gap-3">
              <Button
                onClick={handleCloseEditModal}
                variant="outline"
                className="flex-1 rounded-full h-11"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveProfile}
                disabled={isSaving}
                className="flex-1 rounded-full h-11"
              >
                {isSaving ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </span>
                ) : (
                  'Save Changes'
                )}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* OTP Verification Modal */}
      {otpModal.open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={closeOtpModal}
          />
          <Card className="relative w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-6 md:p-8 border-b border-gray-100 dark:border-white/10 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                  Verify {otpModal.type === 'email' ? 'Email' : 'Phone Number'}
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  Enter the 6-digit code sent to your {otpModal.type === 'email' ? 'email' : 'phone number'}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={closeOtpModal}
                className="rounded-full hover:bg-gray-100 dark:bg-white/10"
              >
                <ArrowLeft className="w-6 h-6 text-gray-400 rotate-90 sm:rotate-0" />
              </Button>
            </div>

            <div className="p-6 md:p-8 space-y-5">
              {otpModal.isSending && (
                <div className="flex items-center justify-center gap-2 text-sm text-gray-600 dark:text-gray-300 py-4">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending verification code...
                </div>
              )}

              {!otpModal.isSending && otpModal.resent && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-xl text-sm text-green-700 flex items-center gap-2">
                  <CheckCircle size={16} />
                  A new code has been sent.
                </div>
              )}

              {!otpModal.isSending && otpModal.error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
                  <XCircle size={16} />
                  {otpModal.error}
                </div>
              )}

              {!otpModal.isSending && (
                <>
                  <OTPInput
                    value={otpModal.otp}
                    onChange={(val) => setOtpModal(prev => ({ ...prev, otp: val }))}
                    disabled={otpModal.isVerifying}
                  />

                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={otpModal.resendTimer > 0 || otpModal.isVerifying}
                      className="text-sm text-primary font-medium hover:underline disabled:text-gray-400 disabled:no-underline"
                    >
                      {otpModal.resendTimer > 0
                        ? `Resend code in ${otpModal.resendTimer}s`
                        : 'Resend code'}
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="p-6 border-t border-gray-100 dark:border-white/10 bg-gray-50/50 dark:bg-white/5 flex gap-3">
              <Button
                onClick={closeOtpModal}
                variant="outline"
                className="flex-1 rounded-full h-11"
                disabled={otpModal.isVerifying}
              >
                Cancel
              </Button>
              <Button
                onClick={handleVerifyOtp}
                disabled={otpModal.isVerifying || otpModal.otp.length !== 6 || otpModal.isSending}
                className="flex-1 rounded-full h-11"
              >
                {otpModal.isVerifying ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verifying...
                  </span>
                ) : (
                  'Verify'
                )}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Phone Update OTP Modal */}
      {phoneUpdateOtpModal.open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={closePhoneUpdateOtpModal}
          />
          <Card className="relative w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-6 md:p-8 border-b border-gray-100 dark:border-white/10 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Update Phone Number</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  Enter the 6-digit code sent to {phoneUpdateOtpModal.newPhone}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={closePhoneUpdateOtpModal}
                className="rounded-full hover:bg-gray-100 dark:bg-white/10"
              >
                <ArrowLeft className="w-6 h-6 text-gray-400 rotate-90 sm:rotate-0" />
              </Button>
            </div>

            <div className="p-6 md:p-8 space-y-5">
              {phoneUpdateOtpModal.isSending && (
                <div className="flex items-center justify-center gap-2 text-sm text-gray-600 dark:text-gray-300 py-4">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending verification code...
                </div>
              )}

              {!phoneUpdateOtpModal.isSending && phoneUpdateOtpModal.resent && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-xl text-sm text-green-700 flex items-center gap-2">
                  <CheckCircle size={16} />
                  A new code has been sent.
                </div>
              )}

              {!phoneUpdateOtpModal.isSending && phoneUpdateOtpModal.error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
                  <XCircle size={16} />
                  {phoneUpdateOtpModal.error}
                </div>
              )}

              {!phoneUpdateOtpModal.isSending && (
                <>
                  <OTPInput
                    value={phoneUpdateOtpModal.otp}
                    onChange={(val) => setPhoneUpdateOtpModal(prev => ({ ...prev, otp: val }))}
                    disabled={phoneUpdateOtpModal.isVerifying}
                  />

                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={handleResendPhoneUpdateOtp}
                      disabled={phoneUpdateOtpModal.resendTimer > 0 || phoneUpdateOtpModal.isVerifying}
                      className="text-sm text-primary font-medium hover:underline disabled:text-gray-400 disabled:no-underline"
                    >
                      {phoneUpdateOtpModal.resendTimer > 0
                        ? `Resend code in ${phoneUpdateOtpModal.resendTimer}s`
                        : 'Resend code'}
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="p-6 border-t border-gray-100 dark:border-white/10 bg-gray-50/50 dark:bg-white/5 flex gap-3">
              <Button
                onClick={closePhoneUpdateOtpModal}
                variant="outline"
                className="flex-1 rounded-full h-11"
                disabled={phoneUpdateOtpModal.isVerifying}
              >
                Cancel
              </Button>
              <Button
                onClick={handleConfirmPhoneUpdate}
                disabled={phoneUpdateOtpModal.isVerifying || phoneUpdateOtpModal.otp.length !== 6 || phoneUpdateOtpModal.isSending}
                className="flex-1 rounded-full h-11"
              >
                {phoneUpdateOtpModal.isVerifying ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verifying...
                  </span>
                ) : (
                  'Confirm Update'
                )}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Audit History Modal */}
      {isAuditModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Overlay */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setIsAuditModalOpen(false)}
          />

          {/* Modal Content */}
          <Card className="relative w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 md:p-8 border-b border-gray-100 dark:border-white/10 flex items-center justify-between sticky top-0 bg-white dark:bg-white/5 z-10">
              <div>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Full Audit History</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Total {allAudits.length} evaluations recorded</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsAuditModalOpen(false)}
                className="rounded-full hover:bg-gray-100 dark:bg-white/10"
              >
                <ArrowLeft className="w-6 h-6 text-gray-400 rotate-90 sm:rotate-0" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-4">
              {allAudits.length === 0 ? (
                <div className="text-center py-12 text-gray-500 dark:text-gray-400">
                  <p>No audit history found.</p>
                </div>
              ) : (
                allAudits.map((audit, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-4 p-4 bg-gray-50 dark:bg-white/5 rounded-2xl hover:bg-gray-100 dark:bg-white/10 transition-colors border border-transparent hover:border-gray-200 dark:border-white/10"
                  >
                    <div className="flex-shrink-0 w-12 h-12 bg-white dark:bg-white/5 rounded-xl flex items-center justify-center shadow-sm">
                      <span className="text-lg font-bold text-gray-600 dark:text-gray-300">{audit.initial}</span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{audit.name}</h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{audit.type}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{audit.date}</p>
                    </div>

                    <StatusBadge status={audit.status} className="text-xs capitalize rounded-md px-3 py-1" />
                  </div>
                ))
              )}
            </div>

            <div className="p-6 border-t border-gray-100 dark:border-white/10 bg-gray-50/50 dark:bg-white/5 flex justify-end sticky bottom-0">
              <Button
                onClick={() => setIsAuditModalOpen(false)}
                className="px-8 rounded-full"
              >
                Close
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}