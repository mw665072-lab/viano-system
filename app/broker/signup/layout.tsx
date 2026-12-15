import { BrokerSignupProvider } from '@/components/auth/broker-signup-state'

export default function Layout({ children }: { children: React.ReactNode }) {
  return <BrokerSignupProvider>{children}</BrokerSignupProvider>
}
