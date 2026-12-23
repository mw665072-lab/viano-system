'use client'
import Link from 'next/link'
import { reconnectionAPI } from '@/lib/reconnections'
import { formatDay } from '@/lib/outreach-dates'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { ReconnectionRowsSkeleton } from '@/components/skeletons/messages'

const panel = 'rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] p-5 space-y-4'
const labels = { celebration: 'Celebration calendar', event: 'Live event', check_in: 'Property check-in' }

export default function CelebrationsPage() {
  const schedule = useKeyedRequest('reconnections', reconnectionAPI.overview)
  return <main className="h-full overflow-y-auto bg-[#F8F9FB] dark:bg-[#0f0f0f] p-4 sm:p-7 text-[#0C1D38] dark:text-gray-100">
    <div className="max-w-5xl mx-auto space-y-6">
      <Link className="text-sm underline lg:hidden" href="/messages">Back to Monthly Message Queue</Link>
      <header><p className="text-sm font-medium text-orange-600">Celebration Calendar &amp; Live Events</p>
        <h1 className="mt-2 text-2xl font-semibold">Reconnection opportunities</h1>
        <p className="mt-2 text-gray-600 dark:text-gray-300">When a client has a gap longer than six months, a relevant celebration or local event can provide a reason to reconnect.</p>
      </header>
      <section className={panel} aria-label="How reconnections work">
        <h2 className="font-semibold">Scheduled around your existing touchpoints</h2>
        <p className="text-sm text-gray-600 dark:text-gray-300">Existing property messages count toward the six-month rule. Matching occasions fill uncovered gaps and appear in the Monthly Message Queue. Your monthly notification links to that queue.</p>
        {schedule.data?.fallback_enabled && <p className="text-sm text-gray-600 dark:text-gray-300">If no suitable occasion is available, a personal property check-in keeps the conversation on schedule. Live events may replace that check-in as its date approaches.</p>}
        {schedule.data && !schedule.data.fallback_enabled && <p className="text-sm text-amber-700">Property check-ins are disabled. Gaps without a matching occasion may remain uncovered.</p>}
        {schedule.data && !schedule.data.coverage_over_cap && <p className="text-sm text-amber-700">The annual message limit takes priority. Some six-month gaps may remain uncovered.</p>}
        <p className="text-sm text-gray-500">Only confirmed interests are used. Every property has its own schedule.</p>
      </section>
      <section aria-labelledby="upcoming-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="upcoming-heading" className="text-lg font-semibold">Upcoming reconnections</h2><p className="text-sm text-gray-500">Next 12 months, in scheduled order</p></div>
          <button className="min-h-11 underline text-sm disabled:opacity-50" disabled={schedule.isLoading} onClick={schedule.refresh}>Refresh schedule</button></div>
        {schedule.error ? <p role="alert">Could not load reconnections. <button className="underline" onClick={schedule.retry}>Retry</button></p>
          : !schedule.data ? <ReconnectionRowsSkeleton />
          : !schedule.data.items.length ? <div className={panel}><p>No additional reconnections are scheduled in the next 12 months.</p><p className="text-sm text-gray-500">Schedules are checked automatically after property processing and hourly as information changes.</p></div>
          : <ol className="space-y-3" aria-label="Scheduled reconnections">{schedule.data.items.map(item => <li key={item.item_id} className={panel}>
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-orange-600">{labels[item.source]}</p><h3 className="mt-1 font-semibold">{item.title}</h3></div>
              <time className="text-sm font-medium" dateTime={item.scheduled_on}>{formatDay(item.scheduled_on)}</time></div>
            <p className="text-sm break-words">{item.homeowner} · {item.address}</p>
            <p className="text-sm text-gray-500">Keeps contact within six months · Due by {formatDay(item.deadline)}{item.matched_interest ? ` · Matches ${item.matched_interest}` : ''}</p>
            {item.event_date && <p className="text-sm text-gray-500">Event date: {formatDay(item.event_date)}</p>}
            {item.annual_cap_exception && <p className="text-xs text-amber-700">Added above the annual limit to maintain six-month coverage.</p>}
            <div className="flex flex-wrap gap-4 text-sm"><Link className="font-semibold text-orange-600 underline" href={`/messages?month=${item.scheduled_on.slice(0, 7)}&property=${encodeURIComponent(item.property_id)}&item=${encodeURIComponent(item.item_id)}`}>View in Monthly Message Queue</Link>
              {item.source_url && /^https?:\/\//.test(item.source_url) && <a className="underline" href={item.source_url} target="_blank" rel="noopener noreferrer">View occasion source</a>}</div>
          </li>)}</ol>}
      </section>
    </div>
  </main>
}
