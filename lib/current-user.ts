"use client"

import { authAPI, type UserResponse } from "./api"
import { fetchShared, mutateShared, useSharedRequest } from "./shared-request"

/**
 * The signed-in user (GET /api/auth/user/me), read through the shared cache so the sidebar, the
 * SMS-consent provider and the header share one request.
 */
const CURRENT_USER_KEY = "auth:user-me"
const CURRENT_USER_MAX_AGE_MS = 60_000

/** `fresh`: ask the server even if a recent answer is cached (after a profile change). */
export const fetchCurrentUser = (fresh = false): Promise<UserResponse> =>
  fetchShared(CURRENT_USER_KEY, authAPI.getUser, fresh ? 0 : CURRENT_USER_MAX_AGE_MS)

export const useCurrentUser = () =>
  useSharedRequest(CURRENT_USER_KEY, authAPI.getUser, { maxAge: CURRENT_USER_MAX_AGE_MS })

/** After a profile change: update the cached user so the sidebar and header show it at once. */
export function updateCurrentUser(update: (user: UserResponse) => UserResponse) {
  mutateShared<UserResponse | undefined>(CURRENT_USER_KEY, (current) => (current ? update(current) : current))
}

const ROLE_LABELS: Record<string, string> = {
  realtor: "Realtor",
  agent: "Real Estate Agent",
  broker: "Broker",
  admin: "Admin",
}

/**
 * The user's role as shown in the app (sidebar card, profile). Both read the same `role` field from
 * /api/auth/user/me through this one formatter, so they can't disagree.
 */
export function formatUserRole(role: string | null | undefined): string {
  const value = role?.trim()
  if (!value) return ""
  return ROLE_LABELS[value.toLowerCase()]
    ?? value.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

/**
 * US numbers as "(727) 423-4870" (10 digits, or 11 starting with 1, with or without +1 and
 * punctuation). Anything else is returned unchanged.
 */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return ""
  const digits = phone.replace(/\D/g, "")
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits
  if (national.length !== 10) return phone
  return `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`
}
