'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { LockKeyhole } from 'lucide-react'
import { brokerAPI, type Action, type Operation } from '@/lib/brokerages'
import { systemLabel } from '@/lib/dashboard-view'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { brokerageDate, brokerageError } from './broker-copy'
import { HistoryTimeline } from './broker-history'
import { OperationDialog, OperationToast } from './broker-operation-dialog'
import { PortfolioError, propertyPlace, usePortfolioAgents } from './broker-portfolio-ui'
import { StatusBadge } from './broker-ui'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'

function RecordCard({ title, children }: { title: string; children: ReactNode }) {
  return <section className={`${s.card} ${s.section} ${p.recordCard}`}><h2>{title}</h2>{children}</section>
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
  if (!property) return <p role="status">Loading property record…</p>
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

  return <>
    <Link className={p.back} href="/broker/properties">‹ Back to properties</Link>
    <section className={p.readOnly}><LockKeyhole size={18} aria-hidden /><p>Read-only brokerage record. Change it with Store or Reassign.</p>
      <button className={s.button} disabled={property.status !== 'active'} title={property.status !== 'active' ? 'Store is available only for Active properties.' : undefined} onClick={() => setAction('store')}>Store</button>
      <button className={`${s.button} ${s.primary}`} disabled={!['active', 'stored'].includes(property.status)} onClick={() => setAction('reassign')}>Reassign</button>
    </section>
    <section className={`${s.card} ${s.section} ${p.detailSummary}`} aria-label="Property summary">
      <StatusBadge status={property.status} /><h2>{property.address || property.name}</h2>
      {propertyPlace(property) && <p className={s.muted}>{propertyPlace(property)}</p>}
      <dl><div><dt>Client</dt><dd>{property.client_name ?? 'Unavailable'}</dd></div><div><dt>Agent</dt><dd>{names.get(property.user_id) ?? 'Unavailable'}</dd></div></dl>
    </section>
    <div className={p.recordGrid}>
      <RecordCard title="Home systems">{property.systems.length ? <ul className={p.recordList}>{property.systems.map(system =>
        <li key={system.system_id}><strong>{systemLabel(system.system_type)}</strong><span>
          {[system.installed_year != null ? `Installed ${system.installed_year}` : system.mfg_year != null ? `Manufactured ${system.mfg_year}` : null, system.age_at_inspection != null ? `${system.age_at_inspection} years at inspection` : 'Age not recorded'].filter(Boolean).join(' · ')}</span></li>)}</ul> : <p className={s.muted}>No systems recorded.</p>}</RecordCard>
      <RecordCard title="Documents">
        <p className={s.muted}>Document links work for 60 seconds, so they open right away.</p>
        {property.documents.length ? <ul className={p.documentList}>{property.documents.map(doc => <li key={doc.document_id}>
          <span><strong>{doc.name}</strong><span className={s.muted}>{doc.type}</span></span>
          <button className={s.button} disabled={!!opening} aria-label={`Open ${doc.name}`} onClick={() => void openDocument(doc.document_id)}>{opening === doc.document_id ? 'Opening…' : 'Open'}</button>
        </li>)}</ul> : <p className={s.muted}>No documents recorded.</p>}
        {fallbackUrl && <a className={s.button} href={fallbackUrl} target="_blank" rel="noopener noreferrer">Open document</a>}
        {documentError && <PortfolioError>{documentError}</PortfolioError>}
      </RecordCard>
      <RecordCard title="Contact history">{property.contacts.length ? <ul className={p.recordList}>{property.contacts.map((contact, index) =>
        <li key={index}><strong>{contact.title || 'Contact recorded'}</strong><span>{[brokerageDate(contact.date), names.get(contact.actor_id)].filter(Boolean).join(' · ')}</span></li>)}</ul> : <p className={s.muted}>No contact history recorded.</p>}</RecordCard>
      <RecordCard title="Improvements and interests">
        {property.improvements.length ? <ul className={p.recordList}>{property.improvements.map((item, index) =>
          <li key={index}><strong>{item.category.replaceAll('_', ' ')}</strong><span>{[item.work_type.replaceAll('_', ' '), item.installed_year].filter(Boolean).join(' · ')}</span></li>)}</ul> : <p className={s.muted}>No improvements recorded.</p>}
        {property.interests.length ? <ul className={p.interests}>{property.interests.map((item, index) => <li className={`${s.chip} ${s.stored}`} key={index}>{item.label || 'Custom interest'}</li>)}</ul> : <p className={s.muted}>No client interests recorded.</p>}
      </RecordCard>
      {Boolean(property.celebrations?.length) && <RecordCard title="Celebrations sent"><ul className={p.recordList}>{property.celebrations.map((item, index) =>
        <li key={index}><strong>{brokerageDate(item.date)}</strong><span>{item.text}</span></li>)}</ul></RecordCard>}
    </div>
    <RecordCard title="Brokerage history for this property">{property.history.length ? <HistoryTimeline events={property.history} names={names} /> : <p className={s.muted}>No brokerage history recorded.</p>}</RecordCard>
    {action && <OperationDialog bid={bid} action={action} agents={agents ?? []} properties={[property]} onClose={() => setAction(null)} onComplete={operation => {
      setResult(operation); setAction(null); request.refresh(); window.dispatchEvent(new Event('viano:broker-operations-changed'))
    }} />}
    <OperationToast result={result} onDismiss={() => setResult(null)} />
  </>
}
