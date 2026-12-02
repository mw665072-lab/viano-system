"use client";

import { useState, useEffect, useMemo } from "react";
import { Eye, EyeOff, ArrowRight, Loader2, CheckCircle, XCircle, ArrowLeft, Mail, Smartphone } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { authAPI, isAuthenticated, saveAuth, LoginResponse, SMS_CONSENT_TEXT, setPendingSmsConsent, flushPendingSmsConsent, getFriendlyErrorMessage, safeNextPath } from "@/lib/api";
import { OTPInput } from "@/components/ui/otp-input";
import { PhoneInput, Country, DEFAULT_COUNTRY, toE164, isValidPhone } from "@/components/ui/phone-input";

// Password requirement validation
interface PasswordRequirement {
  label: string;
  test: (password: string) => boolean;
}

const PASSWORD_REQUIREMENTS: PasswordRequirement[] = [
  { label: "At least 8 characters", test: (p) => p.length >= 8 },
  { label: "One uppercase letter (A-Z)", test: (p) => /[A-Z]/.test(p) },
  { label: "One lowercase letter (a-z)", test: (p) => /[a-z]/.test(p) },
  { label: "One number (0-9)", test: (p) => /[0-9]/.test(p) },
  { label: "One special character (!@#$%^&*)", test: (p) => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(p) },
];

type SignupStep = 1 | 2 | 3;

export default function SignupForm({ brokerage = false }: { brokerage?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = safeNextPath(params.get("next")) ?? (brokerage ? "/broker/plans" : "/dashboard");
  const loginPath = `${brokerage ? "/broker/login" : "/login"}?next=${encodeURIComponent(nextPath)}`;
  const requireVerifiedEmail = brokerage || nextPath === "/broker/invitation";
  const [companyName, setCompanyName] = useState("");

  // Step state
  const [currentStep, setCurrentStep] = useState<SignupStep>(1);

  // Step 1: Account Info
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);

  // Step 2: OTP Verification
  const [emailOtp, setEmailOtp] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [emailOtpAvailable, setEmailOtpAvailable] = useState(true);
  const [emailResendTimer, setEmailResendTimer] = useState(0);
  const [phoneResendTimer, setPhoneResendTimer] = useState(0);

  // Step 3: Password
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showPasswordRequirements, setShowPasswordRequirements] = useState(false);

  // SMS alert consent (TCPA) — affirmative opt-in only, so it always starts unchecked.
  const [smsConsent, setSmsConsent] = useState(false);

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [success, setSuccess] = useState(false);

  // Password validation state
  const passwordValidation = useMemo(() => {
    return PASSWORD_REQUIREMENTS.map((req) => ({
      ...req,
      passed: req.test(password),
    }));
  }, [password]);

  const isPasswordValid = useMemo(() => {
    return passwordValidation.every((req) => req.passed);
  }, [passwordValidation]);

  // Resend countdown timers
  useEffect(() => {
    let emailInterval: NodeJS.Timeout;
    if (emailResendTimer > 0) {
      emailInterval = setInterval(() => {
        setEmailResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(emailInterval);
  }, [emailResendTimer]);

  useEffect(() => {
    let phoneInterval: NodeJS.Timeout;
    if (phoneResendTimer > 0) {
      phoneInterval = setInterval(() => {
        setPhoneResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(phoneInterval);
  }, [phoneResendTimer]);

  // Check if already logged in
  useEffect(() => {
    if (isAuthenticated()) {
      router.replace(brokerage ? "/broker/register" : nextPath);
    }
  }, [router, brokerage, nextPath]);

  const validateEmail = (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const parseErrorMessage = (msg: string): string[] => {
    // Clerk-style validation payloads carry user-friendly long_messages — surface those directly.
    try {
      if (msg.includes('{"errors":[')) {
        const errorData = JSON.parse(msg.substring(msg.indexOf('{')));
        if (errorData.errors && Array.isArray(errorData.errors)) {
          const messages = (errorData.errors as Array<{ long_message?: string; message?: string }>)
            .map((e) => e.long_message || e.message)
            .filter((m): m is string => Boolean(m));
          if (messages.length) return messages;
        }
      }
    } catch {
      // Fall through to generic normalization below.
    }

    // Everything else gets normalized into plain, non-technical language.
    return [getFriendlyErrorMessage(msg)];
  };

  const clearErrors = () => setErrors([]);

  // Step 1: Validate and send phone OTP (required), then email OTP (optional)
  const handleStep1Continue = async () => {
    clearErrors();

    if (brokerage && !companyName.trim()) {
      setErrors(["Please enter your brokerage company name"]);
      return;
    }
    if (!firstName.trim()) {
      setErrors(["Please enter your first name"]);
      return;
    }
    if (!lastName.trim()) {
      setErrors(["Please enter your last name"]);
      return;
    }
    if (!email.trim()) {
      setErrors(["Please enter your email"]);
      return;
    }
    if (!validateEmail(email.trim())) {
      setErrors(["Please enter a valid email address"]);
      return;
    }
    if (!username.trim()) {
      setErrors(["Please enter a username"]);
      return;
    }
    if (username.trim().length < 3) {
      setErrors(["Username must be at least 3 characters"]);
      return;
    }
    // Mirror the backend's username rule here so it's caught on step 1 instead of
    // surfacing only at the final submit on step 3.
    if (!/^[a-zA-Z0-9_-]+$/.test(username.trim())) {
      setErrors(["Username can only contain letters, numbers, hyphens, and underscores"]);
      return;
    }
    if (!mobileNumber.trim()) {
      setErrors(["Please enter your mobile number"]);
      return;
    }
    if (!isValidPhone(country, mobileNumber)) {
      setErrors([
        country.dialCode === "+1"
          ? "Please enter a valid 10-digit mobile number (including area code)."
          : "Please enter a valid mobile number for the selected country.",
      ]);
      return;
    }

    // Combine the selected country code + number into E.164 (e.g. +17274234870).
    const fullPhone = toE164(country.dialCode, mobileNumber);

    setIsLoading(true);
    try {
      // Send phone OTP first (always required)
      const phoneRes = await authAPI.sendPreRegisterOTP({ phone: fullPhone });
      if (phoneRes.success) {
        setPhoneOtpSent(true);
        setPhoneResendTimer(60);
      }

      // Try to send email OTP (optional - returns 200 with success: false if not configured)
      const emailRes = await authAPI.sendPreRegisterOTP({ email: email.trim() });
      if (emailRes.success) {
        setEmailOtpSent(true);
        setEmailResendTimer(60);
        setEmailOtpAvailable(true);
      } else {
        if (requireVerifiedEmail) {
          setErrors(["Email verification is required to join or create a brokerage. Email verification is currently unavailable; please try again later."]);
          return;
        }
        // Email channel not available - disable email OTP
        setEmailOtpAvailable(false);
        setEmailOtpSent(false);
      }

      setCurrentStep(2);
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : "Failed to send verification code";
      setErrors(parseErrorMessage(rawMessage));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendEmailOTP = async () => {
    if (emailResendTimer > 0) return;
    clearErrors();
    setIsLoading(true);
    try {
      const res = await authAPI.sendPreRegisterOTP({ email: email.trim() });
      if (res.success) {
        setEmailOtpSent(true);
        setEmailOtpAvailable(true);
        setEmailResendTimer(60);
      } else {
        if (requireVerifiedEmail) {
          setErrors(["Email verification is required. The code could not be resent; please try again later."]);
        } else {
          setEmailOtpAvailable(false);
        }
      }
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : "Failed to resend email code";
      setErrors(parseErrorMessage(rawMessage));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendPhoneOTP = async () => {
    if (phoneResendTimer > 0) return;
    clearErrors();
    setIsLoading(true);
    try {
      await authAPI.sendPreRegisterOTP({ phone: toE164(country.dialCode, mobileNumber) });
      setPhoneOtpSent(true);
      setPhoneResendTimer(60);
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : "Failed to resend phone code";
      setErrors(parseErrorMessage(rawMessage));
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Validate OTPs and proceed
  const handleStep2Continue = () => {
    clearErrors();

    // Phone OTP is always required
    if (phoneOtp.length !== 6) {
      setErrors(["Please enter the 6-digit phone verification code"]);
      return;
    }
    // Email OTP is only required if email OTP is available
    if ((requireVerifiedEmail || emailOtpAvailable) && emailOtp.length !== 6) {
      setErrors(["Please enter the 6-digit email verification code"]);
      return;
    }

    setCurrentStep(3);
  };

  // Step 3: Submit signup
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    if (!password) {
      setErrors(["Please enter a password"]);
      return;
    }
    if (!isPasswordValid) {
      const failedRequirements = passwordValidation
        .filter((req) => !req.passed)
        .map((req) => req.label);
      setErrors([`Password must include: ${failedRequirements.join(", ")}`]);
      return;
    }
    if (password !== confirmPassword) {
      setErrors(["Passwords do not match"]);
      return;
    }

    setIsLoading(true);

    try {
      const signupPayload: {
        email: string;
        username: string;
        password: string;
        first_name: string;
        last_name: string;
        mobile_number: string;
        phone_otp: string;
        email_otp?: string;
      } = {
        email: email.trim(),
        username: username.trim(),
        password,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        mobile_number: toE164(country.dialCode, mobileNumber),
        phone_otp: phoneOtp,
      };

      // Only include email_otp if it was provided and email OTP is available
      if (emailOtpAvailable && emailOtp.length === 6) {
        signupPayload.email_otp = emailOtp;
      }

      const response = brokerage
        ? await authAPI.brokerageSignup({ ...signupPayload, company_name: companyName.trim(), email_otp: emailOtp })
        : await authAPI.signup(signupPayload);

      if (response.success) {
        setSuccess(true);

        // Persist the SMS opt-in so it survives the signup→login boundary. /sms-consent needs
        // a JWT; signup may not return one, in which case this is flushed on the next login.
        if (smsConsent) {
          setPendingSmsConsent(email.trim());
        }

        if (response.access_token) {
          const authData: LoginResponse = {
            success: true,
            user_id: response.user_id,
            email: email.trim(),
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            access_token: response.access_token
          };
          saveAuth(authData);

          // We hold a token now, so record consent immediately. Best-effort — never blocks the
          // redirect (signup isn't gated on consent), and on failure the flag retries on login.
          await flushPendingSmsConsent(email.trim());

          setTimeout(() => {
            router.push(nextPath);
          }, 2000);
        } else {
          // No token from signup → consent will be sent automatically on the user's first login.
          setTimeout(() => {
            router.push(loginPath);
          }, 2000);
        }
      } else {
        setErrors(["Signup failed. Please try again."]);
      }
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : "Signup failed";
      setErrors(parseErrorMessage(rawMessage));
    } finally {
      setIsLoading(false);
    }
  };

  const handleBack = () => {
    if (currentStep === 2) {
      setCurrentStep(1);
      setEmailOtp("");
      setPhoneOtp("");
    } else if (currentStep === 3) {
      setCurrentStep(2);
      setPassword("");
      setConfirmPassword("");
    }
    clearErrors();
  };

  // Step indicator
  const StepIndicator = () => (
    <div className="flex items-center justify-center gap-2 mb-6">
      {[1, 2, 3].map((step) => (
        <div key={step} className="flex items-center gap-2">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all ${
              currentStep === step
                ? "bg-primary text-white"
                : currentStep > step
                  ? "bg-green-500 text-white"
                  : "bg-white/10 text-gray-400"
            }`}
          >
            {currentStep > step ? <CheckCircle size={16} /> : step}
          </div>
          {step < 3 && (
            <div
              className={`w-8 h-0.5 transition-all ${
                currentStep > step ? "bg-green-500" : "bg-white/10"
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="dark relative min-h-screen w-full flex items-center justify-center bg-[#0f0f0f] p-4 py-10">
      <div className="w-full max-w-md rounded-2xl bg-[#1a1a1a] border border-white/10 shadow-2xl">
        <div className="flex flex-col p-6 sm:p-8">
          <div className="mx-auto w-full">
            {/* Logo */}
            <div className="mb-6 flex justify-center">
              <Image
                src="/Logo.svg"
                alt="Viano Systems"
                width={155}
                height={52}
                style={{ height: "auto" }}
                priority
              />
            </div>

            <h2 className="mb-4 text-center text-2xl font-semibold text-gray-300">
              {brokerage ? "Create your brokerage account" : "Create Account"}
            </h2>

            <p className="mb-5 text-center text-sm text-gray-400">{brokerage ? "Register your company and its administrator. Your team joins through invitations." : "Registering a company?"} <Link href={brokerage ? "/signup" : "/broker/signup"} className="underline text-orange-400">{brokerage ? "Agent signup" : "Brokerage signup"}</Link></p>
            <StepIndicator />

            {/* Success Message */}
            {success && (
              <div className="mb-3 rounded-lg bg-green-500/10 border border-green-500/30 px-4 py-2.5 text-sm text-green-400 flex items-center gap-2 animate-in fade-in duration-200">
                <CheckCircle size={16} />
                Account created! Redirecting...
              </div>
            )}

            {/* Error Messages */}
            {errors.length > 0 && (
              <div className="mb-3 rounded-lg bg-red-500/10 border border-red-500/30 p-3 text-sm text-red-400 animate-in fade-in duration-200">
                <div className="flex items-start gap-2">
                  <XCircle size={16} className="mt-0.5 flex-shrink-0" />
                  <div className="flex flex-col gap-1">
                    {errors.map((err, idx) => (
                      <span key={idx} className="leading-relaxed">
                        {err}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Step 1: Account Info */}
            {currentStep === 1 && (
              <div className="space-y-2.5">
                {brokerage && <label className="block text-sm text-gray-300">Company name<input aria-label="Company name" className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-white" value={companyName} maxLength={200} onChange={e => setCompanyName(e.target.value)} autoComplete="organization" required /></label>}
                <div className="flex gap-2.5">
                  <div className="flex-1">
                    <input
                      id="first_name"
                      name="first_name"
                      type="text"
                      placeholder="First Name *"
                      value={firstName}
                      onChange={(e) => { setFirstName(e.target.value); clearErrors(); }}
                      disabled={isLoading}
                      autoComplete="given-name"
                      className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-gray-400 outline-none transition-all focus:border-[#E8730A] focus:ring-2 focus:ring-[#E8730A]/30 disabled:bg-white/5 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div className="flex-1">
                    <input
                      id="last_name"
                      name="last_name"
                      type="text"
                      placeholder="Last Name *"
                      value={lastName}
                      onChange={(e) => { setLastName(e.target.value); clearErrors(); }}
                      disabled={isLoading}
                      autoComplete="family-name"
                      className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-gray-400 outline-none transition-all focus:border-[#E8730A] focus:ring-2 focus:ring-[#E8730A]/30 disabled:bg-white/5 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>

                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="Email *"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); clearErrors(); }}
                  disabled={isLoading}
                  autoComplete="email"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-gray-400 outline-none transition-all focus:border-[#E8730A] focus:ring-2 focus:ring-[#E8730A]/30 disabled:bg-white/5 disabled:cursor-not-allowed"
                />

                <input
                  id="username"
                  name="username"
                  type="text"
                  placeholder="Username *"
                  value={username}
                  onChange={(e) => { setUsername(e.target.value); clearErrors(); }}
                  disabled={isLoading}
                  autoComplete="username"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-gray-400 outline-none transition-all focus:border-[#E8730A] focus:ring-2 focus:ring-[#E8730A]/30 disabled:bg-white/5 disabled:cursor-not-allowed"
                />

                <PhoneInput
                  id="mobile_number"
                  name="mobile_number"
                  placeholder="Mobile Number *"
                  country={country}
                  onCountryChange={(c) => { setCountry(c); clearErrors(); }}
                  value={mobileNumber}
                  onChange={(v) => { setMobileNumber(v); clearErrors(); }}
                  disabled={isLoading}
                />

                <button
                  onClick={handleStep1Continue}
                  disabled={isLoading}
                  className="group mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-primary py-2.5 text-sm font-semibold text-white transition-all hover:bg-primary/90 disabled:opacity-70 disabled:cursor-not-allowed active:scale-[0.98]"
                >
                  {isLoading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Sending codes...
                    </>
                  ) : (
                    <>
                      Continue
                      <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Step 2: OTP Verification */}
            {currentStep === 2 && (
              <div className="space-y-5">
                {/* Phone OTP - Always required, shown first */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Smartphone size={18} className="text-primary" />
                    <p className="text-sm font-medium text-gray-200">
                      Phone Verification
                    </p>
                    <span className="text-xs text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full font-medium">
                      Required
                    </span>
                    {phoneOtpSent && (
                      <span className="text-xs text-green-400 bg-green-500/10 px-2 py-0.5 rounded-full">
                        Sent
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400">
                    Enter the 6-digit code sent to <span className="font-medium text-gray-200">{country.dialCode} {mobileNumber}</span>
                  </p>
                  <OTPInput
                    value={phoneOtp}
                    onChange={setPhoneOtp}
                    disabled={isLoading || success}
                  />
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={handleResendPhoneOTP}
                      disabled={phoneResendTimer > 0 || isLoading}
                      className="text-xs text-primary font-medium hover:underline disabled:text-gray-400 disabled:no-underline"
                    >
                      {phoneResendTimer > 0
                        ? `Resend phone code in ${phoneResendTimer}s`
                        : "Resend phone code"}
                    </button>
                  </div>
                </div>

                {/* Email OTP - Optional, hidden when unavailable */}
                {emailOtpAvailable && (
                  <>
                    <div className="border-t border-white/10" />
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <Mail size={18} className="text-primary" />
                        <p className="text-sm font-medium text-gray-200">
                          Email Verification
                        </p>
                        <span className="text-xs text-gray-400 bg-white/10 px-2 py-0.5 rounded-full">
                          {requireVerifiedEmail ? "Required" : "Optional"}
                        </span>
                        {emailOtpSent && (
                          <span className="text-xs text-green-400 bg-green-500/10 px-2 py-0.5 rounded-full">
                            Sent
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400">
                        Enter the 6-digit code sent to <span className="font-medium text-gray-200">{email}</span>
                      </p>
                      <OTPInput
                        value={emailOtp}
                        onChange={setEmailOtp}
                        disabled={isLoading || success}
                      />
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={handleResendEmailOTP}
                          disabled={emailResendTimer > 0 || isLoading}
                          className="text-xs text-primary font-medium hover:underline disabled:text-gray-400 disabled:no-underline"
                        >
                          {emailResendTimer > 0
                            ? `Resend email code in ${emailResendTimer}s`
                            : "Resend email code"}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {/* Navigation */}
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleBack}
                    disabled={isLoading}
                    className="flex items-center justify-center gap-2 rounded-full border border-white/10 px-6 py-2.5 text-sm font-semibold text-gray-200 transition-all hover:bg-white/5 disabled:opacity-70"
                  >
                    <ArrowLeft size={16} />
                    Back
                  </button>
                  <button
                    onClick={handleStep2Continue}
                    disabled={isLoading || phoneOtp.length !== 6 || (emailOtpAvailable && emailOtp.length !== 6 && emailOtp.length > 0) || (emailOtpAvailable && emailOtpSent && emailOtp.length === 0)}
                    className="group flex-1 flex items-center justify-center gap-2 rounded-full bg-primary py-2.5 text-sm font-semibold text-white transition-all hover:bg-primary/90 disabled:opacity-70 disabled:cursor-not-allowed active:scale-[0.98]"
                  >
                    Continue
                    <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Password */}
            {currentStep === 3 && (
              <form onSubmit={handleSubmit} className="space-y-2.5">
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Password *"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); clearErrors(); }}
                    onFocus={() => setShowPasswordRequirements(true)}
                    onBlur={() => setTimeout(() => setShowPasswordRequirements(false), 200)}
                    disabled={isLoading || success}
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 pr-12 text-sm text-white placeholder:text-gray-400 outline-none transition-all focus:border-[#E8730A] focus:ring-2 focus:ring-[#E8730A]/30 disabled:bg-white/5 disabled:cursor-not-allowed relative z-0"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10 p-2 text-gray-400 hover:text-gray-200 transition-colors pointer-events-auto inline-flex w-auto"
                    tabIndex={-1}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={18} className="pointer-events-none" /> : <Eye size={18} className="pointer-events-none" />}
                  </button>
                </div>

                {/* Password Requirements */}
                {(showPasswordRequirements || password.length > 0) && (
                  <div className="mt-1 p-3 bg-white/5 rounded-lg border border-white/10 animate-in fade-in slide-in-from-top-1 duration-200">
                    <p className="text-xs font-medium text-gray-400 mb-2">Password must include:</p>
                    <ul className="space-y-1">
                      {passwordValidation.map((req, index) => (
                        <li
                          key={index}
                          className={`flex items-center gap-2 text-xs transition-colors ${req.passed ? 'text-green-400' : 'text-gray-400'}`}
                        >
                          {req.passed ? (
                            <CheckCircle size={14} className="text-green-400 flex-shrink-0" />
                          ) : (
                            <XCircle size={14} className="text-gray-300 flex-shrink-0" />
                          )}
                          <span>{req.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="relative">
                  <input
                    id="confirm_password"
                    name="confirm_password"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Confirm Password *"
                    value={confirmPassword}
                    onChange={(e) => { setConfirmPassword(e.target.value); clearErrors(); }}
                    disabled={isLoading || success}
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 pr-12 text-sm text-white placeholder:text-gray-400 outline-none transition-all focus:border-[#E8730A] focus:ring-2 focus:ring-[#E8730A]/30 disabled:bg-white/5 disabled:cursor-not-allowed relative z-0"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10 p-2 text-gray-400 hover:text-gray-200 transition-colors pointer-events-auto inline-flex w-auto"
                    tabIndex={-1}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                  >
                    {showConfirmPassword ? <EyeOff size={18} className="pointer-events-none" /> : <Eye size={18} className="pointer-events-none" />}
                  </button>
                </div>

                {/* SMS alert consent (TCPA) — optional, starts unchecked. Not a condition of signup. */}
                <label className="flex items-start gap-3 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={smsConsent}
                    onChange={(e) => setSmsConsent(e.target.checked)}
                    disabled={isLoading || success}
                    className="mt-0.5 h-4 w-4 flex-shrink-0 cursor-pointer rounded border-white/20 bg-white/5 accent-[#E8730A] focus:ring-2 focus:ring-[#E8730A]/30 disabled:cursor-not-allowed"
                  />
                  <span className="text-xs leading-relaxed text-gray-400">
                    {SMS_CONSENT_TEXT}
                  </span>
                </label>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleBack}
                    disabled={isLoading}
                    className="flex items-center justify-center gap-2 rounded-full border border-white/10 px-6 py-2.5 text-sm font-semibold text-gray-200 transition-all hover:bg-white/5 disabled:opacity-70"
                  >
                    <ArrowLeft size={16} />
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={isLoading || success}
                    className="group flex-1 flex items-center justify-center gap-2 rounded-full bg-primary py-2.5 text-sm font-semibold text-white transition-all hover:bg-primary/90 disabled:opacity-70 disabled:cursor-not-allowed active:scale-[0.98]"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Creating account...
                      </>
                    ) : success ? (
                      <>
                        <CheckCircle size={16} />
                        Account Created!
                      </>
                    ) : (
                      <>
                        {brokerage ? "Create your brokerage account" : "Create Account"}
                        <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Login Link */}
            <p className="mt-4 text-center text-sm text-gray-400">
              Already have an account?{" "}
              <Link
                href={loginPath}
                className="font-semibold text-white underline decoration-gray-500 underline-offset-2 hover:text-[#E8730A] transition-colors"
              >
                Login
              </Link>
            </p>
            {brokerage && <p className="mt-4 text-center text-sm"><Link className="text-primary underline" href="/broker/register">Register a company with an existing Viano account</Link></p>}
          </div>
        </div>
      </div>
    </div>
  );
}
