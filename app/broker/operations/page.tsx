import { redirect } from 'next/navigation'

/** Pending changes and history now share the Activity page. */
export default function Page() { redirect('/broker/activity') }
