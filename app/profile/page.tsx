"use client"

import React, { useState, useEffect } from "react"
import { fetchCurrentUser, formatUserRole, updateCurrentUser } from "@/lib/current-user"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ArrowLeft, Loader2, CheckCircle, XCircle } from "lucide-react"
import { authAPI, billingAPI, UpdateUserRequest, getCurrentUserId, updateStoredUserName, SMS_CONSENT_TEXT, getFriendlyErrorMessage } from "@/lib/api"
import { Input } from "@/components/ui/input"
import { OTPInput } from "@/components/ui/otp-input"
import { UpgradeModal } from "@/components/billing/upgrade-modal"
import { PhoneInput, Country, DEFAULT_COUNTRY, toE164, isValidPhone, parsePhone } from "@/components/ui/phone-input"
import { useSmsConsent } from "@/common/sms-consent/sms-consent-provider"
import { ProfileOverview } from "@/components/profile/overview"

interface ProfileData {
  name: string;
  role: string;
  email: string;
  phone: string;
  avatar: string;
  emailVerified: boolean;
  phoneVerified: boolean;
}

export default function ProfilePage() {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isBillingLoading, setIsBillingLoading] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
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
    setConsentValue: setSmsConsentValue,
  } = useSmsConsent();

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

  const [profileRevision, setProfileRevision] = useState(0);
  useEffect(() => {
    let live = true;
    setIsLoading(true);
    setError(null);
    fetchCurrentUser(true).then(user => {
      if (!live) return;
      setProfile({ name: `${user.first_name || ''} ${user.last_name || ''}`.trim(),
        role: formatUserRole(user.role), email: user.email || '', phone: user.mobile_number || '',
        avatar: '', emailVerified: !!user.email_verified, phoneVerified: !!user.phone_verified });
      setEditForm({ first_name: user.first_name || '', last_name: user.last_name || '', mobile_number: user.mobile_number || '' });
    }).catch(err => { if (live) setError(getFriendlyErrorMessage(err, 'Unable to load profile')); })
      .finally(() => { if (live) setIsLoading(false); });
    return () => { live = false; };
  }, [profileRevision]);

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
        updateStoredUserName(`${updatedUser.first_name || ''} ${updatedUser.last_name || ''}`.trim());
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
        updateStoredUserName(`${result.user.first_name || ''} ${result.user.last_name || ''}`.trim());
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

  return (
    <div>
      <ProfileOverview profile={profile} loading={isLoading} error={error}
        retry={() => setProfileRevision(v => v + 1)} edit={handleOpenEditModal}
        verify={openOtpModal} upgrade={handleUpgrade} billing={handleManageBilling}
        billingBusy={isBillingLoading} />

      <UpgradeModal
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        onChanged={() => window.dispatchEvent(new Event("viano:billing-changed"))}
      />

      {/* Edit Profile Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Overlay */}
          <div
            className="absolute inset-0 bg-foreground/50 backdrop-blur-sm"
            onClick={handleCloseEditModal}
          />

          {/* Modal Content */}
          <Card className="relative w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-6 md:p-8 border-b border-surface-border flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-ink">Edit Profile</h2>
                <p className="text-sm text-ink-muted mt-1">Update your personal information</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleCloseEditModal}
                className="rounded-full hover:bg-control-hover"
              >
                <ArrowLeft className="w-6 h-6 text-ink-muted rotate-90 sm:rotate-0" />
              </Button>
            </div>

            <div className="p-6 md:p-8 space-y-5">
              {saveError && (
                <div className="p-3 bg-chip-red border border-chip-red rounded-xl text-sm text-chip-red-ink">
                  {saveError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-ink-body mb-1.5">First Name</label>
                <Input
                  type="text"
                  value={editForm.first_name}
                  onChange={(e) => handleEditFormChange('first_name', e.target.value)}
                  placeholder="Enter first name"
                  className="h-11 rounded-xl border-control-border focus:border-primary focus:ring-[#E8730A]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-body mb-1.5">Last Name</label>
                <Input
                  type="text"
                  value={editForm.last_name}
                  onChange={(e) => handleEditFormChange('last_name', e.target.value)}
                  placeholder="Enter last name"
                  className="h-11 rounded-xl border-control-border focus:border-primary focus:ring-[#E8730A]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-body mb-1.5">Phone Number</label>
                <PhoneInput
                  country={editCountry}
                  onCountryChange={setEditCountry}
                  value={editForm.mobile_number}
                  onChange={(v) => handleEditFormChange('mobile_number', v)}
                  placeholder="Enter phone number"
                  className="h-11 rounded-xl"
                />
                <p className="mt-1.5 text-xs text-ink-muted">
                  Changing your number will require a one-time verification code.
                </p>
              </div>
            </div>

            <div className="p-6 border-t border-surface-border bg-control-hover flex gap-3">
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
            className="absolute inset-0 bg-foreground/50 backdrop-blur-sm"
            onClick={closeOtpModal}
          />
          <Card className="relative w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-6 md:p-8 border-b border-surface-border flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-ink">
                  Verify {otpModal.type === 'email' ? 'Email' : 'Phone Number'}
                </h2>
                <p className="text-sm text-ink-muted mt-1">
                  Enter the 6-digit code sent to your {otpModal.type === 'email' ? 'email' : 'phone number'}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={closeOtpModal}
                className="rounded-full hover:bg-control-hover"
              >
                <ArrowLeft className="w-6 h-6 text-ink-muted rotate-90 sm:rotate-0" />
              </Button>
            </div>

            <div className="p-6 md:p-8 space-y-5">
              {otpModal.isSending && (
                <div className="flex items-center justify-center gap-2 text-sm text-ink-muted py-4">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending verification code...
                </div>
              )}

              {!otpModal.isSending && otpModal.resent && (
                <div className="p-3 bg-chip-green border border-chip-green rounded-xl text-sm text-chip-green-ink flex items-center gap-2">
                  <CheckCircle size={16} />
                  A new code has been sent.
                </div>
              )}

              {!otpModal.isSending && otpModal.error && (
                <div className="p-3 bg-chip-red border border-chip-red rounded-xl text-sm text-chip-red-ink flex items-center gap-2">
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
                      className="text-sm text-primary font-medium hover:underline disabled:text-ink-muted disabled:no-underline"
                    >
                      {otpModal.resendTimer > 0
                        ? `Resend code in ${otpModal.resendTimer}s`
                        : 'Resend code'}
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="p-6 border-t border-surface-border bg-control-hover flex gap-3">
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
            className="absolute inset-0 bg-foreground/50 backdrop-blur-sm"
            onClick={closePhoneUpdateOtpModal}
          />
          <Card className="relative w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-6 md:p-8 border-b border-surface-border flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-ink">Update Phone Number</h2>
                <p className="text-sm text-ink-muted mt-1">
                  Enter the 6-digit code sent to {phoneUpdateOtpModal.newPhone}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={closePhoneUpdateOtpModal}
                className="rounded-full hover:bg-control-hover"
              >
                <ArrowLeft className="w-6 h-6 text-ink-muted rotate-90 sm:rotate-0" />
              </Button>
            </div>

            <div className="p-6 md:p-8 space-y-5">
              {phoneUpdateOtpModal.isSending && (
                <div className="flex items-center justify-center gap-2 text-sm text-ink-muted py-4">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending verification code...
                </div>
              )}

              {!phoneUpdateOtpModal.isSending && phoneUpdateOtpModal.resent && (
                <div className="p-3 bg-chip-green border border-chip-green rounded-xl text-sm text-chip-green-ink flex items-center gap-2">
                  <CheckCircle size={16} />
                  A new code has been sent.
                </div>
              )}

              {!phoneUpdateOtpModal.isSending && phoneUpdateOtpModal.error && (
                <div className="p-3 bg-chip-red border border-chip-red rounded-xl text-sm text-chip-red-ink flex items-center gap-2">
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
                      className="text-sm text-primary font-medium hover:underline disabled:text-ink-muted disabled:no-underline"
                    >
                      {phoneUpdateOtpModal.resendTimer > 0
                        ? `Resend code in ${phoneUpdateOtpModal.resendTimer}s`
                        : 'Resend code'}
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="p-6 border-t border-surface-border bg-control-hover flex gap-3">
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

    </div>
  )
}
