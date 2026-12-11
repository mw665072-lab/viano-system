"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useCapabilities } from "@/components/billing/capabilities"
import {
  ApiError,
  getFriendlyErrorMessage,
  getOutreachErrorCode,
  outreachAPI,
  propertyAPI,
  type OutreachCard,
  type OutreachContact,
} from "@/lib/api"
import { ClipboardUnavailableError, copyFromServer, copyFromServerWithImage, findDay, formatDay } from "@/lib/outreach-dates"
import { permitCheckStatus, permitRetrySeconds } from "@/lib/permit-check"

// A refused prepare (409 verification_pending) starts the home's permit check on the server. Ask
// again after the wait the server gives (retry_after_seconds / Retry-After). The server stops waiting
// for a check after about a minute; past 3 minutes of waiting here, ask the Realtor to try again.
const PERMIT_MAX_WAIT_SECONDS = 180

export interface CardNotice {
  tone: "info" | "warning"
  text: string
}

/** What the list and the card compare: the live check status (or, from an older backend, its basis). */
export function permitCheckKey(source: { verification?: OutreachCard["verification"] }): string | null {
  return permitCheckStatus({ verification: source.verification }) ?? source.verification?.basis ?? null
}

/** The Realtor's edit of a draft: `base` is the draft text it was made from. */
export interface DraftEdit {
  base: string
  text: string
}

/** The server's draft no longer matches the one an edit was made from. */
class DraftChangedError extends Error {
  text: string
  constructor(text: string) {
    super("The message changed.")
    this.text = text
  }
}

export type CopyStatus = "copied" | "manual" | "failed" | "changed"
export interface CopyResult {
  status: CopyStatus
  /** The text copied (or to copy by hand). */
  text?: string
  /** With an image: whether it reached the clipboard too. */
  image?: boolean
}

interface Options {
  /** The permit check the list shows for this message: when the card learns another, onChanged runs. */
  listedCheck?: string | null
  /** Something changed server-side (contacted, withdrawn, held): the page should refetch its lists. */
  onChanged?: () => void
  /** False holds every request (e.g. until a list card scrolls into view). */
  enabled?: boolean
}

/**
 * One Messages card: loads it (a database read), prepares its draft once when it's missing or stale,
 * waits out a running permit check, copies the server's draft (or the Realtor's edit of it), and
 * loads the anniversary card image. Used by the dialog and by the Messages page's views.
 *
 * Built only on the /api/outreach endpoints; it never calls the legacy touchpoint detail endpoint.
 * Mount it once per item (key it by item id): its once-per-open guards reset with it.
 */
export function useOutreachCard(itemId: string, { listedCheck, onChanged, enabled = true }: Options = {}) {
  const [card, setCard] = useState<OutreachCard | null>(null)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [loadVersion, setLoadVersion] = useState(0)

  // Draft preparation. Auto-prepare runs at most once per open (guarded by a ref, so StrictMode's
  // double effect in development doesn't call it twice); after that only an explicit action does.
  const { revision: accessRevision, loading: accessLoading, error: accessError, refresh: refreshAccess } = useCapabilities()
  const [cardRevision, setCardRevision] = useState(-1)
  const accessPending = accessLoading || !!accessError || cardRevision !== accessRevision
  const accessGeneration = useRef(0)
  useEffect(() => { accessGeneration.current += 1 }, [accessRevision, accessLoading, accessError])
  const autoPrepareStartedRef = useRef(false)
  const [prepareDone, setPrepareDone] = useState(false)
  const [repreparing, setRepreparing] = useState(false)
  const [prepareError, setPrepareError] = useState<string | null>(null)

  const [notice, setNotice] = useState<CardNotice | null>(null)

  // Permit check (updates that state a system age). `checking`: the server is checking permits for
  // this home (409 verification_pending), asked again after the wait it gives; `held`: on hold until
  // the home's System Update Check is answered (409 awaiting_review).
  const [checking, setChecking] = useState(false)
  const [checkingStalled, setCheckingStalled] = useState(false)
  const [held, setHeld] = useState(false)
  const permitWaitedRef = useRef(0)
  const [permitWaitSeconds, setPermitWaitSeconds] = useState<number | null>(null)
  const permitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const runPrepareRef = useRef<() => void>(() => {})
  // Never two prepare POSTs at once: a request made while one is in flight runs once it settles.
  const prepareInFlightRef = useRef(false)
  const prepareQueuedRef = useRef(false)

  // Copy
  const [copyBusy, setCopyBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [manualCopy, setManualCopy] = useState(false)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Anniversary card image (lazy, after the main card; first view may generate the image).
  const annRequestedRef = useRef(false)
  const [annUrl, setAnnUrl] = useState<string | null>(null)
  const [annError, setAnnError] = useState(false)

  // This instance only ever shows `itemId` (it remounts per item), so "is this response still
  // wanted" is "is this instance still mounted".
  const aliveRef = useRef(true)
  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
      if (permitTimerRef.current) clearTimeout(permitTimerRef.current)
    }
  }, [])

  const onChangedRef = useRef(onChanged)
  useEffect(() => { onChangedRef.current = onChanged }, [onChanged])
  const changed = useCallback(() => onChangedRef.current?.(), [])

  // Load the card: a pure database read. StrictMode's second effect run (development) joins the
  // request already in flight for the same load instead of sending a second GET.
  const cardRequestRef = useRef<{ key: string; promise: Promise<OutreachCard> } | null>(null)
  useEffect(() => {
    if (!enabled) return
    let live = true
    autoPrepareStartedRef.current = false
    const key = `${itemId}|${loadVersion}|${accessRevision}`
    let request = cardRequestRef.current
    if (!request || request.key !== key) {
      const started = { key, promise: outreachAPI.getCard(itemId) }
      const settle = () => {
        if (cardRequestRef.current === started) cardRequestRef.current = null
      }
      started.promise.then(settle, settle)
      cardRequestRef.current = started
      request = started
    }
    request.promise.then(
      (c) => {
        if (live) { setCard(c); setCardRevision(accessRevision); setLoadError(null) }
      },
      (err: unknown) => {
        if (!live) return
        // A 404 (removed, transferred, someone else's) is an expected state, not an error.
        if (!(err instanceof ApiError && err.status === 404)) console.error("Outreach card fetch error:", err)
        setLoadError(err)
        setCardRevision(accessRevision)
      },
    )
    return () => {
      live = false
    }
  }, [itemId, loadVersion, accessRevision, enabled])

  const reloadCard = useCallback(() => {
    const generation = accessGeneration.current
    outreachAPI
      .getCard(itemId)
      .then((c) => {
        if (aliveRef.current && generation === accessGeneration.current) setCard(c)
      })
      .catch((err: unknown) => console.error("Outreach card refetch error:", err))
  }, [itemId])

  const markWithdrawn = useCallback(() => {
    setCard((c) => (c ? { ...c, withdrawn: true } : c))
    setNotice(null)
    changed()
  }, [changed])

  const showNotFound = useCallback((err: unknown) => {
    setLoadError(err)
    changed()
  }, [changed])

  const waitForPermitCheck = useCallback((err: unknown) => {
    setChecking(true)
    if (permitWaitedRef.current >= PERMIT_MAX_WAIT_SECONDS) {
      setCheckingStalled(true)
      setPermitWaitSeconds(null)
      return
    }
    const seconds = permitRetrySeconds(err)
    permitWaitedRef.current += seconds
    setPermitWaitSeconds(seconds)
    if (permitTimerRef.current) clearTimeout(permitTimerRef.current)
    permitTimerRef.current = setTimeout(() => {
      permitTimerRef.current = null
      if (aliveRef.current) runPrepareRef.current()
    }, seconds * 1000)
  }, [])

  const resetPermitWait = () => {
    permitWaitedRef.current = 0
    setPermitWaitSeconds(null)
    setCheckingStalled(false)
  }

  const markHeld = useCallback(() => {
    setHeld(true)
    setChecking(false)
    setNotice(null)
    changed()
  }, [changed])

  const runPrepare = useCallback(() => {
    if (prepareInFlightRef.current) {
      prepareQueuedRef.current = true
      return
    }
    if (permitTimerRef.current) {
      clearTimeout(permitTimerRef.current)
      permitTimerRef.current = null
    }
    prepareInFlightRef.current = true
    const generation = accessGeneration.current
    outreachAPI
      .prepare(itemId)
      .then((c) => {
        if (!aliveRef.current || generation !== accessGeneration.current) return
        setCard(c)
        setChecking(false)
        setCheckingStalled(false)
        setPermitWaitSeconds(null)
        setPrepareError(c.withdrawn || c.draft.status === "ready" ? null : "The message isn't ready yet.")
      })
      .catch((err: unknown) => {
        if (!aliveRef.current || generation !== accessGeneration.current) return
        const code = getOutreachErrorCode(err)
        if (code === "verification_pending") return waitForPermitCheck(err)
        if (code === "awaiting_review") return markHeld()
        if (code === "withdrawn") return markWithdrawn()
        if (err instanceof ApiError && err.status === 404) return showNotFound(err)
        console.error("Outreach prepare error:", err)
        setChecking(false)
        setPrepareError(getFriendlyErrorMessage(err, "We couldn't prepare the message. Please try again."))
      })
      .finally(() => {
        prepareInFlightRef.current = false
        if (!aliveRef.current) return
        if (prepareQueuedRef.current) {
          prepareQueuedRef.current = false
          if (!permitTimerRef.current) runPrepareRef.current()
          return
        }
        if (generation !== accessGeneration.current) return
        setPrepareDone(true)
        setRepreparing(false)
      })
  }, [itemId, markWithdrawn, markHeld, showNotFound, waitForPermitCheck])

  useEffect(() => {
    runPrepareRef.current = runPrepare
  }, [runPrepare])

  // Keep the list in step with the card: refetch the list once per permit status it doesn't show.
  const notifiedCheckRef = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (!card || listedCheck === undefined) return
    const check = permitCheckKey(card)
    if (check === listedCheck || notifiedCheckRef.current === check) return
    notifiedCheckRef.current = check
    changed()
  }, [card, listedCheck, changed])

  // On hold for a System Update Check: nothing to prepare or copy until it's answered.
  const isHeld = held || card?.verification?.check_status === "awaiting_review" || card?.verification?.state === "awaiting_review"
  const needsPrepare = enabled && !accessPending && !!card && !card.withdrawn && !isHeld && card.draft.status !== "ready"

  useEffect(() => {
    if (!needsPrepare || autoPrepareStartedRef.current) return
    autoPrepareStartedRef.current = true
    runPrepare()
  }, [needsPrepare, runPrepare])

  const anniversaryYear = card && !card.withdrawn ? card.anniversary_year : null

  const fetchAnniversaryCard = useCallback(() => {
    propertyAPI
      .getAnniversaryCard(itemId)
      .then((res) => {
        if (!aliveRef.current) return
        if (res.card_url) setAnnUrl(res.card_url)
        else setAnnError(true)
      })
      .catch((err: unknown) => {
        if (!aliveRef.current) return
        console.error("Anniversary card fetch error:", err)
        setAnnError(true)
      })
  }, [itemId])

  useEffect(() => {
    if (anniversaryYear == null || annRequestedRef.current) return
    annRequestedRef.current = true
    fetchAnniversaryCard()
  }, [anniversaryYear, fetchAnniversaryCard])

  const flashCopied = () => {
    setCopied(true)
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
    copiedTimerRef.current = setTimeout(() => setCopied(false), 2500)
  }

  /**
   * Copy the draft. Call it directly from the tap (iOS needs the request to start inside it). The
   * server's text is fetched first, so an outdated draft is never copied; with an edit, the edit is
   * copied only while the server's draft is still the one it was made from. `image` also puts that
   * image on the clipboard when the browser allows it.
   */
  const copy = useCallback((edit?: DraftEdit | null, image?: string | null): Promise<CopyResult> => {
    if (!card || copyBusy) return Promise.resolve({ status: "failed" })
    const getText = () => outreachAPI.copy(itemId).then((r) => {
      if (edit && r.text !== edit.base) throw new DraftChangedError(r.text)
      return edit ? edit.text : r.text
    })
    const pending = image
      ? copyFromServerWithImage(getText, image)
      : copyFromServer(getText).then((text) => ({ text, image: false }))
    setCopyBusy(true)
    setCopyError(null)
    setManualCopy(false)
    return pending
      .then(({ text, image: imageCopied }): CopyResult => {
        if (!aliveRef.current) return { status: "copied", text, image: imageCopied }
        if (!edit) setCard((c) => (c && c.draft.text !== text ? { ...c, draft: { ...c.draft, text } } : c))
        flashCopied()
        return { status: "copied", text, image: imageCopied }
      })
      .catch((err: unknown): CopyResult => {
        if (!aliveRef.current) return { status: "failed" }
        if (err instanceof ClipboardUnavailableError) {
          if (!edit) setCard((c) => (c && c.draft.text !== err.text ? { ...c, draft: { ...c.draft, text: err.text } } : c))
          setManualCopy(true)
          return { status: "manual", text: err.text }
        }
        if (err instanceof DraftChangedError) {
          setCard((c) => (c ? { ...c, draft: { ...c.draft, status: "ready", text: err.text } } : c))
          setNotice({ tone: "warning", text: "This message changed since you edited it. Review the updated message, then copy again." })
          return { status: "changed" }
        }
        const code = getOutreachErrorCode(err)
        if (code === "draft_stale" || code === "draft_not_ready") {
          // Show the updated draft for review. Never auto-copy it.
          setNotice({ tone: "warning", text: "This update changed. Review the updated message, then copy again." })
          setPrepareError(null)
          setRepreparing(true)
          runPrepare()
          return { status: "changed" }
        }
        if (code === "withdrawn") { markWithdrawn(); return { status: "failed" } }
        if (code === "awaiting_review") { markHeld(); return { status: "failed" } }
        if (code === "verification_pending") {
          resetPermitWait()
          waitForPermitCheck(err)
          return { status: "failed" }
        }
        if (err instanceof ApiError && err.status === 404) { showNotFound(err); return { status: "failed" } }
        console.error("Outreach copy error:", err)
        setCopyError(getFriendlyErrorMessage(err, "We couldn't copy the message. Please try again."))
        return { status: "failed" }
      })
      .finally(() => {
        if (aliveRef.current) setCopyBusy(false)
      })
  }, [card, copyBusy, itemId, runPrepare, markWithdrawn, markHeld, waitForPermitCheck, showNotFound])

  const prepareAgain = () => {
    setPrepareError(null)
    setRepreparing(true)
    runPrepare()
  }

  const checkAgain = () => {
    resetPermitWait()
    setRepreparing(true)
    runPrepare()
  }

  /** A System Update Check was answered (or found closed): show the outcome and refresh. */
  const reviewAnswered = (message: string) => {
    setNotice({ tone: "info", text: message })
    reloadCard()
    changed()
  }

  const contacted = (contact: OutreachContact) => {
    setCard((c) => (c ? { ...c, contact } : c))
    setNotice(null)
    changed()
  }

  const alreadyContacted = (serverMessage: string) => {
    const day = findDay(serverMessage)
    setNotice({
      tone: "info",
      text: day ? `Already marked contacted on ${formatDay(day)}.` : serverMessage || "This update was already marked contacted.",
    })
    reloadCard()
    changed()
  }

  /** The insurance check resolved: prepare again with the new answer. */
  const insuranceResolved = () => {
    autoPrepareStartedRef.current = false
    reloadCard()
    changed()
  }

  /** A celebration or event choice changed the draft: load it again. */
  const draftInputsChanged = () => {
    setLoadVersion((v) => v + 1)
    setPrepareDone(false)
    setCopied(false)
    setCopyError(null)
    changed()
  }

  const retryLoad = () => {
    setLoadError(null)
    setLoadVersion((v) => v + 1)
  }

  const retryAnniversary = () => {
    setAnnError(false)
    fetchAnniversaryCard()
  }

  const isLoading = !card && !loadError
  const notFound = loadError instanceof ApiError && loadError.status === 404
  const draftLoading = !checking && (repreparing || (needsPrepare && !prepareDone && !prepareError))
  const draftText = card && card.draft.status === "ready" ? card.draft.text : null
  const review = card?.review ?? null
  const answeredReview = !!review && review.status !== "open"
  /** Pending and sendable: what Mark sent and Copy act on. */
  const sendable = !!card && !loadError && !card.withdrawn && !card.contact && !review && !isHeld

  return {
    itemId,
    card,
    loadError,
    isLoading,
    notFound,
    retryLoad,
    accessPending,
    accessError,
    refreshAccess,
    notice,
    setNotice,
    checking,
    checkingStalled,
    permitWaitSeconds,
    checkAgain,
    isHeld,
    draftLoading,
    draftText,
    prepareError,
    prepareAgain,
    review,
    answeredReview,
    sendable,
    copy,
    copyBusy,
    copied,
    copyError,
    manualCopy,
    anniversaryYear,
    annUrl,
    annError,
    retryAnniversary,
    markWithdrawn,
    showNotFound,
    reviewAnswered,
    contacted,
    alreadyContacted,
    insuranceResolved,
    draftInputsChanged,
  }
}

export type OutreachCardState = ReturnType<typeof useOutreachCard>
