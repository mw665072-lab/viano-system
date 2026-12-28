'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { brokerAPI, type Action, type Operation } from '@/lib/brokerages'
import { systemLabel } from '@/lib/dashboard-view'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { brokerageDate, brokerageError } from './broker-copy'
import { HistoryTimeline } from './broker-history'
import { OperationDialog, OperationToast } from './broker-operation-dialog'
import { PortfolioError, propertyPlace, usePortfolioAgents } from './broker-portfolio-ui'
import { PageHeading, ReadOnlyBadge, StatusBadge } from './broker-ui'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'
import { BrokerPropertySkeleton } from '@/components/skeletons/broker'

function RecordCard({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <section className={`${s.card} ${s.section} ${p.recordCard}`}><h2>{title}</h2>{note && <p className={s.muted}>{note}</p>}{children}</section>
}

export default function BrokerPropertyDetail({ bid, propertyId }: { bid: string; propertyId: string }) {
  const request = useKeyedRequest(`${bid}:${propertyId}`, () => brokerAPI.detail(bid, propertyId))
  const { data: agents } = usePortfolioAgents(bid)
  const [opening, setOpening] = useState('')
  const [documentError, setDocumentError] = useState('')
  const [fallbackUrl, setFallbackUrl] = useState('')
  const [action, setAction] = useState<Action | null>(null)
  const [result, setResult] = useState<Operation | null>(null)
  if (request.error) return <PortfolioError retry={request.retry}>Could not load this property record.</PortfolioError>
  const property = request.data
  if (!property) return <BrokerPropertySkeleton />
  const names = new Map(agents?.map(agent => [agent.user_id, agent.name]))

  async function openDocument(id: string) {
    const tab = window.open('about:blank', '_blank')
    if (tab) tab.opener = null
    setOpening(id)
    setDocumentError('')
    setFallbackUrl('')
    try {
      const link = await brokerAPI.documentLink(bid, propertyId, id)
      const url = new URL(link.url)
      if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error()
      if (tab && !tab.closed) tab.location.replace(url.href)
      else setFallbackUrl(url.href)
    } catch (error) {
      tab?.close()
      setDocumentError(brokerageError(error, 'Could not open the document. Try again.'))
    } finally { setOpening('') }
  }

  const agent = names.get(property.user_id)
  const place = propertyPlace(property)
  const address = property.address || property.name
  const facts = [property.client_name, place].filter(Boolean).join(', ')

  return <>
    <PageHeading crumb={<><Link href="/broker/properties">Clients</Link> / {property.client_name || address}</>} title={address}
      subtitle={<>{facts && `${facts}. `}{property.status === 'stored' ? 'Stored.' : agent ? `Assigned to ${agent}.` : ''}</>}>
      <StatusBadge status={property.status} /><ReadOnlyBadge />
      {property.status === 'stored' ? <button className={`${s.button} ${s.primary}`} onClick={() => setAction('activate')}>Reactivate</button> : <>
        <button className={s.button} disabled={property.status !== 'active'} onClick={() => setAction('store')}>Store</button>
        <button className={`${s.button} ${s.primary}`} disabled={property.status !== 'active'} onClick={() => setAction('reassign')}>Reassign</button></>}
    </PageHeading>
    {!['active', 'stored'].includes(property.status) && <p className={`${s.note} ${s.noteAmber}`}>A change to this property is still in progress. <Link className="underline" href="/broker/activity">View activity</Link></p>}
    <div className={s.split}>
      <div className={s.stack}>
        <RecordCard title="Home systems">{property.systems.length ? <table className={s.table}>
          <thead><tr>{['System', 'Made', 'Installed', 'Age at inspection'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{property.systems.map(system => <tr key={system.system_id}><td data-label="System"><strong>{systemLabel(system.system_type)}</strong></td>
            <td data-label="Made">{system.mfg_year ?? '—'}</td><td data-label="Installed">{system.installed_year ?? '—'}</td>
            <td data-label="Age at inspection">{system.age_at_inspection != null ? `${system.age_at_inspection} years` : 'Not recorded'}</td></tr>)}</tbody></table> : <p className={s.muted}>No systems recorded.</p>}</RecordCard>
        <RecordCard title="Contact history" note="Only what an agent marked as contacted">{property.contacts.length ? <table className={s.table}>
          <thead><tr>{['Date', 'Touchpoint', 'Contacted by'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{property.contacts.map((contact, index) => <tr key={index}><td data-label="Date">{brokerageDate(contact.date)}</td>
            <td data-label="Touchpoint">{contact.title || 'Contact recorded'}</td><td data-label="Contacted by">{names.get(contact.actor_id) ?? 'A former team member'}</td></tr>)}</tbody></table> : <p className={s.muted}>No contact history recorded.</p>}</RecordCard>
        <RecordCard title="Assignment history">{property.history.length ? <HistoryTimeline events={property.history} names={names} /> : <p className={s.muted}>No brokerage history recorded.</p>}</RecordCard>
      </div>
      <div className={s.stack}>
        <RecordCard title="Documents">
          {property.documents.length ? <ul className={p.documentList}>{property.documents.map(doc => <li key={doc.document_id}>
            <span><strong>{doc.name}</strong><span className={s.muted}>{doc.type}</span></span>
            <button className={s.button} disabled={!!opening} aria-label={`Open ${doc.name}`} onClick={() => void openDocument(doc.document_id)}>{opening === doc.document_id ? 'Opening…' : 'Open'}</button>
          </li>)}</ul> : <p className={s.muted}>No documents recorded.</p>}
          {fallbackUrl && <a className={s.button} href={fallbackUrl} target="_blank" rel="noopener noreferrer">Open document</a>}
          {documentError && <PortfolioError>{documentError}</PortfolioError>}
        </RecordCard>
        <RecordCard title="Negotiated wins" note="Amounts and notes stay private to the agent">
          {property.improvements.length ? <ul className={p.recordList}>{property.improvements.map((item, index) =>
            <li key={index}><strong>{item.category.replaceAll('_', ' ')}</strong><span>{[item.work_type.replaceAll('_', ' '), item.installed_year].filter(Boolean).join(' · ')}</span></li>)}</ul> : <p className={s.muted}>None recorded.</p>}
        </RecordCard>
        <RecordCard title="Interests">
          {property.interests.length ? <ul className={p.interests}>{property.interests.map((item, index) => <li className={`${s.chip} ${s.gray}`} key={index}>{item.label || 'Custom interest'}</li>)}</ul> : <p className={s.muted}>None recorded.</p>}
        </RecordCard>
      </div>
    </div>
    {action && <OperationDialog bid={bid} action={action} agents={agents ?? []} properties={[property]} onClose={() => setAction(null)} onComplete={operation => {
      setResult(operation); setAction(null); request.refresh(); window.dispatchEvent(new Event('viano:broker-operations-changed'))
    }} />}
    <OperationToast result={result} onDismiss={() => setResult(null)} />
  </>
}
