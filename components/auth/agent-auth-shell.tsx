import Link from 'next/link'
import Image from 'next/image'
import { CalendarDays, MessageSquareText, ArrowUpRight, Building2, FileUp, Users } from 'lucide-react'
import s from './agent-auth.module.css'

function Logo({ dark = false, brokerage = false }: { dark?: boolean; brokerage?: boolean }) {
  return <div className={s.logoRow}><Link href="/" className={s.logo} aria-label="Viano home"><Image src={dark ? '/Logo.svg' : '/logo-dark.svg'} alt="Viano" width={155} height={52} priority /></Link>{brokerage && <span className={s.brokerageChip}>For brokerages</span>}</div>
}

export default function AgentAuthShell({ children, signup = false, brokerage = false }: { children: React.ReactNode; signup?: boolean; brokerage?: boolean }) {
  return <main className={`${s.shell} ${signup ? s.signupShell : ''}`}>
    <aside className={s.brand}>
      <Logo dark brokerage={brokerage} />
      <div className={s.pitch}>{brokerage ? <>
        <h2>Run your whole team in Viano.</h2>
        <p>Invite your agents, see every home they care for, and keep client relationships with the company.</p>
      </> : signup ? <>
        <h2>Start with your first two homes, free.</h2>
        <p>Add a past client&apos;s home and Viano works out when each system needs attention, and drafts the message for you.</p>
      </> : <>
        <span className={s.brandEyebrow}>BE THERE FOR WHAT COMES NEXT</span>
        <h2>Every home.<br />A lasting <span>connection.</span></h2>
        <p>Stay in touch with every homeowner you&apos;ve helped. Know who to contact, when, and what to say.</p>
      </>}</div>
      <ul className={s.features}>
        {brokerage ? <>
          <li><span><Users size={20} aria-hidden="true" /></span>Invite agents and set how many homes each one gets</li>
          <li><span><Building2 size={20} aria-hidden="true" /></span>See every home your team cares for in one place</li>
        </> : <>
          {signup && <li><span><FileUp size={20} aria-hidden="true" /></span>Upload an inspection report — we pull out the systems</li>}
          <li><span><CalendarDays size={20} aria-hidden="true" /></span>A weekly list of clients to reach out to</li>
          <li><span><MessageSquareText size={20} aria-hidden="true" /></span>Ready-to-send messages, written for each home</li>
        </>}
      </ul>
      {!signup && <div className={s.brandFooter}><span>Built for relationships that last.</span><ArrowUpRight size={20} aria-hidden="true" /></div>}
    </aside>
    <section className={s.formPanel}>
      <div className={s.mobileLogo}><Logo brokerage={brokerage} /></div>
      <div className={s.card}>{children}</div>
    </section>
  </main>
}
