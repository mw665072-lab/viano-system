'use client'

import { useState } from 'react'
import { brokerAPI } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { brokerageError } from './broker-copy'
import { PortfolioError } from './broker-portfolio-ui'
import s from './broker-overview.module.css'
import { LinesSkeleton } from '@/components/skeletons/pages'

export function BrokerEnrollment({ bid, changed }: { bid: string; changed: () => void }) {
  const request = useKeyedRequest(bid, () => brokerAPI.candidates(bid))
  const [ids, setIds] = useState<string[]>([])
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <details className={`${s.card} ${s.section} space-y-4`}><summary className="cursor-pointer font-semibold">Enroll your personal properties</summary>
    <p>Only properties you explicitly select become visible to the brokerage. The brokerage retains enrolled records after you leave; your unenrolled properties remain personal.</p>
    {request.error ? <PortfolioError retry={request.retry}>Could not load properties to enroll.</PortfolioError> : !request.data ? <LinesSkeleton label="Loading properties" /> : <fieldset className="space-y-3"><legend>Select properties to enroll</legend>{request.data.items.map(p => <label className="flex gap-3" key={p.property_id}><input type="checkbox" checked={ids.includes(p.property_id)} onChange={e => setIds(old => e.target.checked ? [...old, p.property_id] : old.filter(id => id !== p.property_id))} /><span>{p.name} · {p.address}</span></label>)}{!request.data.items.length && <p>No eligible personal properties.</p>}</fieldset>}
    <label className="flex gap-3"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>I agree to enroll the selected properties and give this brokerage continuing access to their records.</span></label>
    <button className={`${s.button} ${s.primary}`} disabled={busy || !consent || !ids.length} onClick={async () => { setBusy(true); setError(''); try { await brokerAPI.enroll(bid, ids, consent); setIds([]); setConsent(false); request.refresh(); changed() } catch (e) { setError(brokerageError(e)) } finally { setBusy(false) } }}>Enroll selected properties</button>
    {error && <p role="alert" className={s.inlineError}>{error}</p>}
  </details>
}
