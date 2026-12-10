"use client"

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react"
import { onAuthCleared } from "./api"

/**
 * A small shared request cache, so several components (and React StrictMode's double effect run)
 * asking for the same data send one request.
 *
 * - Requests for the same key while one is in flight join it instead of sending another.
 * - A successful result is reused for `maxAge` ms (default 2 s); after that the next caller refetches
 *   in the background while the old data stays on screen.
 * - Errors are never reused: the next caller tries again.
 *
 * Keys are scoped to the signed-in user, so one account never sees another's cached data.
 */

export interface SharedSnapshot<T> {
  data: T | undefined
  hasData: boolean
  error: unknown
  /** True while a request for this key is in flight. */
  pending: boolean
}

interface Entry<T> {
  snapshot: SharedSnapshot<T>
  promise: Promise<T> | null
  settledAt: number
  listeners: Set<() => void>
}

export const DEFAULT_MAX_AGE_MS = 2000

const EMPTY: SharedSnapshot<never> = Object.freeze({ data: undefined, hasData: false, error: null, pending: false })
const entries = new Map<string, Entry<unknown>>()

function scope(key: string): string {
  const user = typeof window === "undefined" ? null : window.localStorage.getItem("userId")
  return `${user ?? "anonymous"}|${key}`
}

function getEntry<T>(key: string): Entry<T> {
  const scoped = scope(key)
  let entry = entries.get(scoped) as Entry<T> | undefined
  if (!entry) {
    entry = { snapshot: EMPTY, promise: null, settledAt: 0, listeners: new Set() }
    entries.set(scoped, entry as Entry<unknown>)
  }
  return entry
}

function update<T>(entry: Entry<T>, patch: Partial<SharedSnapshot<T>>) {
  entry.snapshot = { ...entry.snapshot, ...patch }
  entry.listeners.forEach((listener) => listener())
}

/** Fetch `key`, joining a request already in flight and reusing a result newer than `maxAge`. */
export function fetchShared<T>(key: string, fetcher: () => Promise<T>, maxAge = DEFAULT_MAX_AGE_MS): Promise<T> {
  const entry = getEntry<T>(key)
  if (entry.promise) return entry.promise
  if (entry.snapshot.hasData && Date.now() - entry.settledAt < maxAge) return Promise.resolve(entry.snapshot.data as T)

  const promise = fetcher().then(
    (data) => {
      if (entry.promise === promise) {
        entry.promise = null
        entry.settledAt = Date.now()
        update(entry, { data, hasData: true, error: null, pending: false })
      }
      return data
    },
    (error: unknown) => {
      if (entry.promise === promise) {
        entry.promise = null
        update(entry, { error, pending: false })
      }
      throw error
    },
  )
  entry.promise = promise
  // A retry after an error shows the loading state again; a refresh keeps the data on screen.
  update(entry, { pending: true, error: null })
  return promise
}

/** Change cached data in place (e.g. after a dismiss), so every reader updates together. */
export function mutateShared<T>(key: string, updater: (current: T | undefined) => T) {
  const entry = getEntry<T>(key)
  update(entry, { data: updater(entry.snapshot.data), hasData: true })
}

/** Forget every cached result. Runs on sign-out. */
export function clearSharedRequests() {
  entries.clear()
}
onAuthCleared(clearSharedRequests)

export interface SharedRequest<T> {
  data: T | undefined
  error: unknown
  /** True until the first response for this key arrives (and again while retrying after an error). */
  isLoading: boolean
  /** True while any request for this key is in flight, including background refreshes. */
  isFetching: boolean
  /** Refetch now, keeping current data on screen. */
  refresh: () => Promise<T | undefined>
  /** Change the cached data for every reader of this key. */
  mutate: (updater: (current: T | undefined) => T) => void
}

/**
 * Read `key` through the shared cache. `key: null` fetches nothing (e.g. until access is known).
 * Safe under StrictMode: the second effect run joins the first request.
 */
export function useSharedRequest<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  { maxAge = DEFAULT_MAX_AGE_MS }: { maxAge?: number } = {},
): SharedRequest<T> {
  const fetcherRef = useRef(fetcher)
  useEffect(() => {
    fetcherRef.current = fetcher
  })

  const subscribe = useCallback(
    (listener: () => void) => {
      if (key == null) return () => {}
      const entry = getEntry<T>(key)
      entry.listeners.add(listener)
      return () => {
        entry.listeners.delete(listener)
        // Nobody is reading a failed key any more: drop the error so a later visit starts clean.
        if (entry.listeners.size === 0 && !entry.snapshot.hasData && !entry.promise) entries.delete(scope(key))
      }
    },
    [key],
  )
  const getSnapshot = useCallback(
    () => (key == null ? (EMPTY as SharedSnapshot<T>) : getEntry<T>(key).snapshot),
    [key],
  )
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY as SharedSnapshot<T>)

  useEffect(() => {
    if (key == null) return
    fetchShared(key, () => fetcherRef.current(), maxAge).catch(() => {
      // The error is in the snapshot; callers render it.
    })
  }, [key, maxAge])

  const refresh = useCallback(async () => {
    if (key == null) return undefined
    try {
      return await fetchShared(key, () => fetcherRef.current(), 0)
    } catch {
      return undefined
    }
  }, [key])

  const mutate = useCallback(
    (updater: (current: T | undefined) => T) => {
      if (key != null) mutateShared(key, updater)
    },
    [key],
  )

  return {
    data: snapshot.data,
    error: snapshot.error,
    isLoading: key != null && !snapshot.hasData && !snapshot.error,
    isFetching: snapshot.pending,
    refresh,
    mutate,
  }
}
