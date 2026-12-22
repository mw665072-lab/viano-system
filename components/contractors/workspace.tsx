"use client"

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Lock, MapPin, Wrench } from 'lucide-react'
import { ClientSearch } from '@/common/mobile-shell/client-search'
import { useHideMobileChrome } from '@/common/mobile-shell/chrome'
import { useCapabilities } from '@/components/billing/capabilities'
import { PlanLimitNotice } from '@/components/billing/plan-limit-notice'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError, propertyAPI } from '@/lib/api'
import { celebrationAPI } from '@/lib/celebrations'
import {
  advertisesFreeEstimates, contractorAPI, contractorClients, contractorEntry, contractorErrorCode, contractorErrorMessage, updateEstimates,
  contractorIntro, contractorPropertyAddress, SEARCH_RADIUS, SHORTLIST_LIMIT, type ContractorSearch, type ContractorShare, type SearchLocation,
} from '@/lib/contractors'
import { useCurrentUser } from '@/lib/current-user'
import { useBillingStatus } from '@/lib/dashboard-data'
import { copyText } from '@/lib/outreach-dates'
import { fetchShared, useSharedRequest } from '@/lib/shared-request'
import { ContractorCard, Initials, Shortlist, ShortlistCount, TradeGrid, TradeIcon, input, navigateButtons, panel, positive, primary, secondary } from './parts'
import './workspace.css'

const isLocked = (error: unknown) => error instanceof ApiError && error.status === 403 && contractorErrorCode(error) === 'feature_locked'
const isCompleteAddress = (address: string) => /^\d+\S*\s+\S/.test(address) && (/,\s*[^,]+,\s*[a-z]{2,}(?:\s+\d{5}(?:-\d{4})?)?$/i.test(address) || /\s\d{5}(?:-\d{4})?$/.test(address))
type SearchAttempt = { location: SearchLocation; trade: string; firstName?: string }
type ShareState = { payload: ContractorShare; status: 'logging' | 'failed' | 'logged'; method: 'copy' | 'share'; error?: unknown }

export function ContractorsWorkspace({ initialClient, initialTrade }: { initialClient: string; initialTrade: string }) {
  useHideMobileChrome(true)
  const access = useCapabilities()
  const billing = useBillingStatus()
  const user = useCurrentUser()
  const plan = billing.data?.plan
  const capability = access.capabilities.contractor_search ?? billing.data?.capabilities?.contractor_search
  const paid = capability?.allowed ?? user.data?.capabilities?.paid ?? (plan && plan !== 'free' && (!billing.data?.status || billing.data.status === 'active'))

  const [mode, setMode] = useState<'client' | 'address'>('client')
  const [pickerOpen, setPickerOpen] = useState(false)
  const closePicker = useCallback(() => setPickerOpen(false), [])
  const [client, setClient] = useState(initialClient)
  const [property, setProperty] = useState('')
  const [changingProperty, setChangingProperty] = useState(false)
  const [address, setAddress] = useState('')
  const [trade, setTrade] = useState(initialTrade)
  const [review, setReview] = useState(false)
  const [result, setResult] = useState<ContractorSearch | null>(null)
  const [recipient, setRecipient] = useState('')
  const [searching, setSearching] = useState(false)
  const [failedSearch, setFailedSearch] = useState<{ error: unknown; attempt: SearchAttempt } | null>(null)
  const [selection, setSelection] = useState<string[]>([])
  const [editedIntro, setEditedIntro] = useState<string | null>(null)
  const [filter, setFilter] = useState({ free: false, top: false, licensed: false, distance: SEARCH_RADIUS })
  const [deliveryBusy, setDeliveryBusy] = useState(false)
  const [deliveryError, setDeliveryError] = useState('')
  const [manualText, setManualText] = useState('')
  const [shareState, setShareState] = useState<ShareState | null>(null)
  const searchPending = useRef(false)
  const selectionTouched = useRef(false)
  const estimateAttempts = useRef(0)
  const lastSearchKey = useRef<string | null>(null)
  const sharePending = useRef(false)
  const more = useRef<HTMLDialogElement>(null)
  const resultsRegion = useRef<HTMLElement>(null)
  const [searchesSettled, setSearchesSettled] = useState(0)
  const mobileScreen = useRef<HTMLDivElement>(null)

  const trades = useSharedRequest(paid === false ? null : 'contractors:trades', contractorAPI.trades)
  const serverLocked = isLocked(trades.error) || isLocked(failedSearch?.error) || isLocked(shareState?.error)
  const locked = paid === false || serverLocked
  const properties = useSharedRequest(locked ? null : 'property:my-properties', propertyAPI.getUserProperties, { maxAge: 0 })
  const linkedClients = useSharedRequest(locked ? null : 'celebrations:overview', celebrationAPI.overview)
  const clients = properties.data && !linkedClients.isLoading ? contractorClients(properties.data, linkedClients.data) : undefined
  const chosenClient = clients?.find(row => row.id === client)
  const chosenHomes = chosenClient?.homes ?? []
  const chosenHome = chosenHomes.find(home => home.property_id === property) ?? (chosenHomes.length === 1 ? chosenHomes[0] : undefined)
  const activeTrade = trades.data?.find(item => item.key === trade)
  const quickTrades = trades.data?.slice(0, 6) ?? []
  if (activeTrade && !quickTrades.some(item => item.key === activeTrade.key)) quickTrades[5] = activeTrade
  const searchZip = mode === 'address' ? address.trim().match(/\b(\d{5})(?:-\d{4})?$/)?.[1] : undefined
  const suggested = result?.results.filter(row => result.auto_pick.includes(row.place_id) && advertisesFreeEstimates(row)).map(row => row.place_id) ?? []
  const selected = result?.results.filter(row => selection.includes(row.place_id)) ?? []
  const intro = editedIntro ?? (result && selected.length ? contractorIntro(result, selected, recipient) : '')
  const entries = selected.map(contractorEntry).join('\n\n')
  const text = [intro.trim(), entries].filter(Boolean).join('\n\n')
  const searchCode = contractorErrorCode(failedSearch?.error)
  const full = selected.length >= SHORTLIST_LIMIT
  const savedAddress = chosenHome && contractorPropertyAddress(chosenHome)
  const currentLocation: SearchLocation | null = mode === 'client'
    ? (chosenClient?.clientId ? { client_id: chosenClient.clientId, ...(property ? { property_id: property } : {}) }
      : savedAddress ? { address: savedAddress } : null)
    : (isCompleteAddress(address.trim()) ? { address: address.trim() } : null)
  const propertyRequired = searchCode === 'property_required' && failedSearch?.attempt.location.client_id === client
  const visibleRows = result?.results.filter(row => (
    row.distance_mi <= filter.distance && (!filter.free || advertisesFreeEstimates(row)) &&
    (!filter.top || row.rating >= 4.5) && (!filter.licensed || row.licensed?.value === true)
  )) ?? []
  const freeCount = result?.counts.free_estimates ?? 0
  useEffect(() => {
    if (!result?.pending_estimates?.length || locked || searching) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      estimateAttempts.current++
      try {
        const update = await contractorAPI.estimates(result)
        if (cancelled) return
        const next = updateEstimates(result, update)
        if (estimateAttempts.current >= 8) next.pending_estimates = []
        setResult(next)
        if (!selectionTouched.current) setSelection(next.auto_pick)
      } catch {
        if (!cancelled) setResult({ ...result, pending_estimates: [] })
      }
    }, estimateAttempts.current === 0 ? 1500 : 3000)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [result, locked, searching])
  const groups = [
    { label: 'Offer free estimates', rows: visibleRows.filter(advertisesFreeEstimates) },
    { label: 'Other top-rated', rows: visibleRows.filter(row => !advertisesFreeEstimates(row)) },
  ]
  const choices = clients?.map(row => ({
    id: row.id, name: row.name, address: row.homes.map(home => home.address).join(' · '),
  }))
  const quickChoices = choices?.slice(0, 3) ?? []
  const selectedChoice = choices?.find(choice => choice.id === client)
  if (selectedChoice && !quickChoices.some(choice => choice.id === client)) quickChoices.push(selectedChoice)

  const canDeliver = selected.length > 0 && !locked && !deliveryBusy && shareState?.status !== 'failed'
  const nativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function search(attempt: SearchAttempt) {
    if (locked || searchPending.current) return
    searchPending.current = true
    setSearching(true)
    setFailedSearch(null)
    try {
      const key = `contractors:search:${JSON.stringify([attempt.location, attempt.trade, SEARCH_RADIUS])}`
      // Reuse a recent query when returning to it. Searching the current query again requests fresh evidence.
      const refresh = lastSearchKey.current === key
      const response = await fetchShared(key, () => contractorAPI.search(attempt.location, attempt.trade), refresh ? 0 : 30 * 60_000)
      lastSearchKey.current = key
      estimateAttempts.current = 0
      selectionTouched.current = false
      setResult(response)
      setRecipient(response.client?.first_name || attempt.firstName || '')
      const picks = new Set(response.auto_pick)
      setSelection(response.results.filter(row => picks.has(row.place_id) && advertisesFreeEstimates(row)).map(row => row.place_id).slice(0, SHORTLIST_LIMIT))
      setEditedIntro(null)
      setFilter({ free: false, top: false, licensed: false, distance: SEARCH_RADIUS })
    } catch (error) {
      setFailedSearch({ error, attempt })
    } finally {
      searchPending.current = false
      setSearching(false)
      setSearchesSettled(count => count + 1)
    }
  }

  // The Search button can sit far from the results (below them on phones, beside a scrolled column on
  // tablets), and it is disabled while searching, which drops keyboard focus. When a search settles,
  // bring an out-of-view results heading into view and focus it; if it is in view, focus it only when
  // focus was lost.
  useEffect(() => {
    if (!searchesSettled) return
    const region = resultsRegion.current
    if (!region || region.offsetParent === null) return
    const heading = region.querySelector<HTMLElement>('#contractors-results-heading')
    const { top, bottom } = (heading ?? region).getBoundingClientRect()
    const inView = top >= 0 && bottom <= window.innerHeight
    if (!inView) (heading ?? region).scrollIntoView({ block: 'start' })
    const focusLost = !document.activeElement || document.activeElement === document.body
    if (heading && (!inView || focusLost)) heading.focus({ preventScroll: true })
  }, [searchesSettled])

  function submitSearch(key = activeTrade?.key) {
    if (currentLocation && key) void search({ location: currentLocation, trade: key,
      firstName: mode === 'client' ? chosenClient?.name.split(/\s+/, 1)[0] : undefined })
  }

  function changeLocation() {
    if (!isLocked(failedSearch?.error)) setFailedSearch(null)
    setChangingProperty(false)
  }

  function chooseClient(id: string) {
    if (id === client) return
    setResult(null)
    setClient(id)
    setProperty('')
    changeLocation()
  }

  function chooseTrade(key: string, run: boolean) {
    setTrade(key)
    more.current?.close()
    if (!propertyRequired && run) submitSearch(key)
  }

  function toggle(id: string) {
    selectionTouched.current = true
    setSelection(ids => ids.includes(id) ? ids.filter(value => value !== id) : ids.length < SHORTLIST_LIMIT ? [...ids, id] : ids)
  }

  function restorePicks() {
    selectionTouched.current = true
    setSelection(ids => {
      const missing = suggested.filter(id => !ids.includes(id))
      return [...ids, ...missing].slice(0, SHORTLIST_LIMIT)
    })
  }

  async function logShare(payload: ContractorShare, method: ShareState['method']) {
    if (sharePending.current) return
    sharePending.current = true
    setShareState({ payload, method, status: 'logging' })
    try {
      await contractorAPI.share(payload)
      setShareState({ payload, method, status: 'logged' })
    } catch (error) {
      setShareState({ payload, method, status: 'failed', error })
    } finally {
      sharePending.current = false
    }
  }

  async function deliver(method: ShareState['method']) {
    if (!result || !canDeliver || sharePending.current) return
    selectionTouched.current = true
    const payload = { search_id: result.search_id, client_id: result.client?.id ?? null, place_ids: selected.map(row => row.place_id), message: text }
    setDeliveryBusy(true)
    setDeliveryError('')
    setManualText('')
    setShareState(null)
    try {
      if (method === 'copy') await copyText(payload.message)
      else await navigator.share({ text: payload.message })
    } catch (error) {
      if (method === 'copy') {
        setDeliveryError('Clipboard access is unavailable. You can copy the full message below.')
        setManualText(payload.message)
      } else if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setDeliveryError('Sharing is unavailable. Use Copy message + list.')
      }
      return
    } finally {
      setDeliveryBusy(false)
    }
    await logShare(payload, method)
  }

  function goToReview(show: boolean) {
    setReview(show)
    mobileScreen.current?.closest('main')?.scrollTo(0, 0)
    requestAnimationFrame(() => mobileScreen.current?.querySelector<HTMLElement>(show ? '#ready-heading' : '#contractors-heading')?.focus({ preventScroll: true }))
  }

  const deliveryStatus = <>
    {deliveryError && <p role="alert" className="text-sm text-danger-ink">{deliveryError}</p>}
    {manualText && <textarea aria-label="Full message to copy" readOnly value={manualText} rows={5} className={input} onFocus={event => event.target.select()} />}
    {shareState && <>
      <p role="status" className="text-sm font-bold text-chip-green-ink">{shareState.method === 'copy' ? 'Copied' : 'Shared'}</p>
      {shareState.status === 'logging' && <p role="status" className="text-xs text-ink-muted">Logging the share…</p>}
      {shareState.status === 'logged' && <p role="status" className="text-xs text-ink-muted">Share logged.</p>}
      {shareState.status === 'failed' && <div className="space-y-2">
        <p role="alert" className="text-sm text-danger-ink">Share logging failed. {isLocked(shareState.error) ? 'A paid plan is required.' : contractorErrorMessage(shareState.error, 'Try again to log the message you already copied or shared.')}</p>
        <details className="text-sm text-ink-body"><summary className="cursor-pointer font-bold">View the saved message</summary><textarea aria-label="Saved message" readOnly rows={5} value={shareState.payload.message} className={`${input} mt-2`} /></details>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} disabled={locked} onClick={() => void logShare(shareState.payload, shareState.method)}>Retry logging</button>
          <button type="button" className={secondary} disabled={isLocked(shareState.error)} onClick={() => setShareState(null)}>Dismiss</button>
        </div>
      </div>}
    </>}
  </>

  const copyButton = <button type="button" className={`${primary} flex-1`} disabled={!canDeliver || shareState?.status === 'logging'} onClick={() => void deliver('copy')}>Copy message + list</button>
  const resetAccess = () => {
    setFailedSearch(null)
    setShareState(current => current && isLocked(current.error) ? { ...current, error: undefined } : current)
    access.refresh()
    void billing.refresh()
    void trades.refresh()
  }

  return <div ref={mobileScreen} className="contractors-page font-manrope text-ink">
    <div className="mb-3 flex min-h-11 items-center justify-between gap-2 px-1 md:hidden">
      {review ? <><button type="button" className="min-h-11 text-sm font-bold text-ink-body" onClick={() => goToReview(false)}>‹ Results</button><ShortlistCount count={selected.length} total={result?.counts.total ?? 0} /></>
        : <Link href="/profile" className="inline-flex min-h-11 items-center text-sm font-bold text-ink-body">‹ Profile</Link>}
    </div>
    <h1 id="contractors-heading" tabIndex={-1} className={`mb-4 text-2xl font-extrabold md:hidden ${review ? 'hidden' : ''}`}>Contractors</h1>

    <div className="contractors-grid">
      <div className={`min-w-0 space-y-2.5 md:space-y-4 ${review ? 'hidden md:block' : ''}`}>
        <section className={`${panel} space-y-2.5 md:space-y-3`} aria-labelledby="contractors-client">
          <h2 id="contractors-client" className="sr-only font-extrabold md:not-sr-only">1. Choose a client</h2>
          <div role="group" aria-label="Search by" className="flex gap-2">
            <button type="button" aria-pressed={mode === 'client'} className={mode === 'client' ? primary : secondary} disabled={searching || locked} onClick={() => { setMode('client'); changeLocation() }}>My clients</button>
            <button type="button" aria-pressed={mode === 'address'} className={mode === 'address' ? primary : secondary} disabled={searching || locked} onClick={() => { setMode('address'); changeLocation() }}>Street address</button>
          </div>
          {mode === 'client' ? <>
            {!!quickChoices.length && <ul aria-label="Quick client choices" className="grid gap-2">
              {quickChoices.map(choice => {
                const active = choice.id === client
                const displayAddress = active && chosenHome ? chosenHome.address : choice.address
                return <li key={choice.id}>
                  <button type="button" aria-pressed={active} disabled={searching || locked} onClick={() => chooseClient(choice.id)}
                    className={`${secondary} w-full justify-start gap-2 text-left aria-pressed:border-selected-border aria-pressed:bg-primary-tint`}>
                    <Initials name={choice.name} />
                    <span className="min-w-0">
                      <span className="block truncate">{choice.name}</span>
                      {displayAddress && <span className="block truncate text-xs font-medium text-ink-muted">{displayAddress}</span>}
                    </span>
                    {active && <Check size={16} aria-hidden="true" className="ml-auto shrink-0 text-primary-strong" />}
                  </button>
                </li>
              })}
            </ul>}
            <button type="button" disabled={searching || locked} onClick={() => setPickerOpen(true)} className={`${secondary} w-full justify-start gap-2 text-left`}>
              <MapPin size={18} aria-hidden="true" />Choose a client
            </button>
          </> : <label className="block text-xs font-bold text-ink-muted">Complete street address
            <input type="text" value={address} autoComplete="street-address" maxLength={400} disabled={searching || locked} className={`${input} mt-1`}
              placeholder="123 Main St, Tampa, FL 33602" onChange={event => { setAddress(event.target.value); changeLocation() }} />
          </label>}
          {mode === 'client' && chosenHomes.length > 1 && !propertyRequired && <button type="button" className="min-h-8 text-xs font-bold text-primary-strong underline underline-offset-2" disabled={searching || locked}
            aria-expanded={changingProperty} onClick={() => setChangingProperty(value => !value)}>{property ? 'Change property' : `Choose from ${chosenHomes.length} linked properties`}</button>}
          {mode === 'client' && changingProperty && !propertyRequired && <div role="group" aria-label="Choose a property" className="grid gap-2">
            {/* The pressed home shows a check and a strong border (3:1 or more), so it never relies on colour alone. */}
            {chosenHomes.map(home => <button key={home.property_id} type="button" className={`${secondary} justify-start gap-2 text-left aria-pressed:border-primary-strong aria-pressed:bg-primary-tint`} disabled={searching || locked} aria-pressed={property === home.property_id} onClick={() => {
              if (property === home.property_id) return
              setResult(null)
              setProperty(home.property_id)
            }}>
              <span className="min-w-0 flex-1">{home.address}</span>
              {property === home.property_id && <Check size={16} aria-hidden="true" className="shrink-0 text-primary-strong" />}
            </button>)}
          </div>}
        </section>

        {!locked && <section className={`${panel} space-y-3`} aria-labelledby="contractors-service">
          <h2 id="contractors-service" className="sr-only font-extrabold md:not-sr-only">2. What does the client need?</h2>
          {trades.isLoading && <Skeleton className="h-20 rounded-xl" />}
          {Boolean(trades.error) && <p role="alert" className="text-sm text-danger-ink">Couldn’t load services. <button type="button" className="font-bold underline" onClick={() => void trades.refresh()}>Retry</button></p>}
          {trades.data && <>
            <div className="hidden md:block"><TradeGrid activeTrade={trade} trades={trades.data} choose={key => chooseTrade(key, false)} /></div>
            <div className="flex min-w-0 items-start gap-2 md:hidden">
              <div className="min-w-0 flex-1"><TradeGrid mobile activeTrade={trade} trades={quickTrades} choose={key => chooseTrade(key, true)} /></div>
              <button type="button" className={secondary} onClick={() => more.current?.showModal()}>More</button>
            </div>
            <dialog ref={more} aria-label="All services" className="contractors-service-dialog fixed inset-x-0 bottom-0 m-0 w-full max-w-none rounded-t-[20px] bg-surface p-4 text-ink backdrop:bg-black/50 md:hidden">
              <div className="mb-3 flex items-center justify-between"><h2 className="font-extrabold">All services</h2><button type="button" className={secondary} onClick={() => more.current?.close()}>Close</button></div>
              <TradeGrid activeTrade={trade} trades={trades.data} choose={key => chooseTrade(key, true)} />
            </dialog>
          </>}
          <div className={`contractors-actions ${result && mode === "client" && !changingProperty && chosenHome?.address === result.location.street ? "hidden md:block" : ""}`}>
            <button type="button" disabled={!currentLocation || !activeTrade || searching || propertyRequired} className={`${primary} w-full`} onClick={() => submitSearch()}>
              {searching ? 'Searching…' : activeTrade ? `Search ${activeTrade.plural}${searchZip ? ` near ${searchZip}` : ''}` : 'Search'}
            </button>
          </div>
        </section>}
      </div>

      <section ref={resultsRegion} aria-label="Contractor results" className={`${panel} scroll-mt-4 space-y-4 ${review && !locked ? 'hidden md:block' : ''}`}>
        {locked ? <div className="space-y-3">
          <Lock className="text-primary-strong" aria-hidden="true" />
          <PlanLimitNotice title="Contractors is on Core and up." action={capability?.billing_action === 'manage_billing' && !serverLocked ? 'update_payment' : 'upgrade'}
            message="An active paid plan unlocks contractor search." onPlanChanged={resetAccess} />
          {shareState && deliveryStatus}
        </div> : <>
          <div className="flex gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-tint text-primary-strong">{result ? <TradeIcon icon={trades.data?.find(item => item.key === result.trade.key)?.icon} /> : <Wrench size={18} aria-hidden="true" />}</span>
            <div className="min-w-0">
              <h2 id="contractors-results-heading" tabIndex={-1} className="scroll-mt-4 text-xl font-extrabold">{result ? `Top-rated ${result.trade.plural} near ${[result.location.city, result.location.state].filter(Boolean).join(', ') || result.location.street}` : 'Local contractors'}</h2>
              <p className="text-sm text-ink-muted">{result ? `${result.counts.total} local companies · free estimates first` : 'Choose a location and service to find nearby companies.'}</p>
            </div>
          </div>

          {failedSearch && <div className="space-y-2 rounded-xl bg-control p-3">
            <p role="alert" className="text-sm text-danger-ink">{contractorErrorMessage(failedSearch.error, 'Couldn’t search for contractors. Please try again.')}</p>
            {propertyRequired && <>
              {chosenHomes.map(home => <button key={home.property_id} type="button" className={`${secondary} mr-2 text-left`} onClick={() => {
                setProperty(home.property_id)
                setChangingProperty(true)
                void search({ location: { client_id: client, property_id: home.property_id }, trade: trade || failedSearch.attempt.trade })
              }}>Search near {home.address}</button>)}
              {!chosenHomes.length && <button type="button" className={secondary} onClick={() => { void properties.refresh(); void linkedClients.refresh() }}>Reload properties</button>}
            </>}
            {(!searchCode || searchCode === 'provider_unavailable') && <button type="button" className={secondary} onClick={() => void search(failedSearch.attempt)}>Retry search</button>}
            {searchCode === 'trade_unsupported' && <button type="button" className={secondary} onClick={() => { setTrade(''); void trades.refresh(); changeLocation() }}>Reload services</button>}
          </div>}

          {searching ? <div aria-label="Loading contractors" aria-busy="true" className="space-y-3">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-28 rounded-[18px]" />)}</div>
          : result && (result.results.length ? <>
            <div aria-label="Filter results" role="group" className="flex flex-wrap gap-2" onKeyDown={event => navigateButtons(event, 1)}>
              <button type="button" className={secondary} aria-pressed={filter.free} onClick={() => setFilter(value => ({ ...value, free: !value.free }))}>Free estimates only</button>
              <label className={`${secondary} gap-1`}>
                <span className="sr-only">Distance</span>
                <select className="bg-control" value={filter.distance} onChange={event => setFilter(value => ({ ...value, distance: Number(event.target.value) }))}>
                  <option value={25}>Within 25 mi</option><option value={10}>Within 10 mi</option>
                </select>
              </label>
              <button type="button" className={secondary} aria-pressed={filter.top} onClick={() => setFilter(value => ({ ...value, top: !value.top }))}>4.5+ stars</button>
              {result.results.some(row => row.licensed?.value === true) && <button type="button" className={secondary} aria-pressed={filter.licensed} onClick={() => setFilter(value => ({ ...value, licensed: !value.licensed }))}>License verified</button>}
            </div>
            <div className="rounded-xl bg-chip-green p-3 text-sm text-chip-green-ink">
              <p className="font-extrabold">Free estimates first</p>
              <p aria-live="polite">
                {freeCount > 0 ? `${freeCount} ${freeCount === 1 ? 'company advertises' : 'companies advertise'} free estimates. ` : null}
                {result.pending_estimates?.length ? 'Checking contractor websites…' : freeCount === 0 && 'No free estimates are confirmed yet.'}
              </p>
              {!full && suggested.some(id => !selection.includes(id)) && <button type="button" className="mt-1 min-h-9 font-bold underline" onClick={restorePicks}>Restore suggested picks</button>}
            </div>
            {full && <p className="text-xs text-ink-muted">You can send up to {SHORTLIST_LIMIT}.</p>}
            {!visibleRows.length && <p className="text-sm text-ink-muted">No contractors match these filters.</p>}
            {groups.filter(group => group.rows.length).map(group => <section key={group.label} aria-label={group.label}>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink-muted">{group.label} · {group.rows.length}</p>
              <ul className="space-y-2">{group.rows.map(row => <ContractorCard key={row.place_id} contractor={row} selected={selection.includes(row.place_id)} full={full} toggle={() => toggle(row.place_id)} />)}</ul>
            </section>)}
            <p className="text-xs text-ink-muted">Ranked by advertised free estimates, then distance, rating, and verified license. Free-estimate evidence comes from company websites or Viano records.</p>
          </> : <p className="text-sm text-ink-muted">No {result.trade.plural} found within {result.radius_mi} mi.</p>)}
        </>}
      </section>

      {!locked && <section aria-labelledby="ready-heading" className={`${panel} contractors-shortlist space-y-4 ${review ? '' : 'hidden md:block'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="ready-heading" tabIndex={-1} className="text-xl font-extrabold">Ready-to-send list</h2><ShortlistCount count={selected.length} total={result?.counts.total ?? 0} />
        </div>
        {selected.length > 0 && <p className="text-sm text-ink-muted">Remove any contractors you don’t want. The list updates in your message.</p>}
        <Shortlist recipient={recipient} selected={selected} intro={intro} setIntro={value => { selectionTouched.current = true; setEditedIntro(value) }} toggle={toggle} />
        <div className="contractors-actions hidden flex-wrap gap-2 md:flex">
          {copyButton}
          {selected.length > 0 && <button type="button" className={secondary} onClick={() => { selectionTouched.current = true; setSelection([]) }}>Clear</button>}
        </div>
        {deliveryStatus}
      </section>}
    </div>

    {!locked && <div className="contractors-mobile-actions md:hidden">
      {review ? <>{nativeShare && <button className={secondary} type="button" disabled={!canDeliver || shareState?.status === 'logging'} onClick={() => void deliver('share')}>Share…</button>}{copyButton}</>
        : <><div className="flex min-w-0 flex-1 flex-col items-start gap-1 text-sm font-extrabold">{selected.length} added
          {selected.length > 0 && selected.every(advertisesFreeEstimates) && <span className={positive}><Check size={12} aria-hidden="true" />All with free estimates</span>}
        </div><button type="button" className={primary} disabled={!selected.length} onClick={() => goToReview(true)}>Review &amp; copy</button></>}
    </div>}

    <ClientSearch open={pickerOpen && !locked} onClose={closePicker} picker={{ choices, error: !properties.data && Boolean(properties.error), retry: () => void properties.refresh(), onSelect: chooseClient }} />
  </div>
}
