"use client"

import { useEffect, useSyncExternalStore } from "react"

/**
 * Lets a full-screen phone page (e.g. a message's detail) hide the shell's top bar and tab bar while
 * it's showing, and bring its own bars. Only affects phones: both bars are hidden from 768px anyway.
 */

let hiders = 0
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** While `active`, the phone top bar and tab bar are hidden. */
export function useHideMobileChrome(active: boolean) {
  useEffect(() => {
    if (!active) return
    hiders += 1
    emit()
    return () => {
      hiders -= 1
      emit()
    }
  }, [active])
}

export function useMobileChromeHidden(): boolean {
  return useSyncExternalStore(subscribe, () => hiders > 0, () => false)
}
