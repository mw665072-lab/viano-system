'use client'
import { useState } from 'react'
import { celebrationAPI, type CelebrationPlan } from '@/lib/celebrations'

export function CelebrationEditor({ plan, onChanged }: { plan: CelebrationPlan; onChanged: () => void }) {
  const [text, setText] = useState(plan.text)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(skip = false) {
    setBusy(true); setError('')
    try { await celebrationAPI.edit(plan, text, skip); onChanged() }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not save the celebration.'); }
    finally { setBusy(false) }
  }
  return <section className="rounded-xl border border-orange-200 dark:border-orange-900 p-4 space-y-3">
    <h3 className="font-semibold">Celebration details</h3>
    <p className="text-sm">{plan.matched_interest} · {plan.starts_on}{plan.ends_on !== plan.starts_on ? ` to ${plan.ends_on}` : ''}</p>
    {plan.status === 'planned' ? <>
      <label className="block text-sm">Personal message
        <textarea aria-label="Personal message" className="mt-2 w-full rounded-lg border p-3 bg-transparent" rows={3} maxLength={300} value={text} onChange={e => setText(e.target.value)} disabled={busy} />
      </label>
      <p className="text-xs text-gray-500">Add a detail you know. Two sentences, no links or sales pitch. Copying is available during the occasion and does not mark contact.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="min-h-11 px-4 rounded-lg bg-orange-500 text-white disabled:opacity-50" disabled={busy || !text.trim() || text === plan.text} onClick={() => save()}>Save wording</button>
        <button type="button" className="min-h-11 px-4 rounded-lg border disabled:opacity-50" disabled={busy} onClick={() => save(true)}>Skip this occasion</button>
      </div>
    </> : <p className="text-sm">{plan.status === 'contacted' ? `Contacted ${plan.contacted_on}. The message is preserved in history.` : `This occasion is ${plan.status}.`}</p>}
    {error && <p role="alert" className="text-sm text-red-600">{error} Refresh the card if it changed elsewhere.</p>}
  </section>
}
