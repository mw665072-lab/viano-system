import { SignupProvider } from '@/components/auth/signup-state'

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SignupProvider>{children}</SignupProvider>
}
