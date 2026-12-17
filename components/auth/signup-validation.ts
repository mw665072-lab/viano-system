import { ApiError } from '@/lib/api'

export const passwordRules = [
  { label: 'At least 8 characters', test: (value: string) => value.length >= 8 },
  { label: 'A number', test: (value: string) => /[0-9]/.test(value) },
  { label: 'An uppercase letter', test: (value: string) => /[A-Z]/.test(value) },
  { label: 'A special character', test: (value: string) => /[^\p{L}\p{N}\s]/u.test(value) },
]

export function signupFailure(error: unknown): { field?: string; message: string; code?: string } {
  const detail = error instanceof ApiError && error.detail && typeof error.detail === 'object' ? error.detail as { code?: string; field?: string } : {}
  const code = detail.code
  if (error instanceof ApiError && (error.status === 429 || code === 'rate_limited')) return { message: 'Too many tries. Wait a minute, then resend the code.', code: 'rate_limited' }
  if (code === 'verification_expired') return { message: 'That code expired. Tap Resend code to get a new one.', code }
  if (code === 'form_code_incorrect' || (error instanceof ApiError && /invalid or expired phone verification code/i.test(error.message))) return { message: "That code didn't match. Check the latest text and try again.", code: 'form_code_incorrect' }
  if (code === 'form_identifier_exists') return { field: detail.field === 'mobile_number' ? 'mobile_number' : 'email', message: detail.field === 'mobile_number' ? 'This number is already linked to an account.' : 'An account with this email already exists. Log in instead.', code }
  if (code === 'form_password_pwned') return { field: 'password', message: 'This password has shown up in a data breach. Choose a different one.', code }
  if (code === 'form_password_validation_failed') return { field: 'password', message: 'Use at least 8 characters, a number, an uppercase letter, and a special character.', code }
  return { message: 'Something went wrong. Try again.' }
}
