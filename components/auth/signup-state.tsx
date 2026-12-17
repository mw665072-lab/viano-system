'use client'

import { createContext, useContext, useState, type Dispatch, type SetStateAction } from 'react'
import type { CountryCode } from 'libphonenumber-js/min'

export type SignupDetails = { first_name: string; last_name: string; email: string; mobile_number: string; password: string; country: CountryCode; agreed: boolean }
export const EMPTY_DETAILS: SignupDetails = { first_name: '', last_name: '', email: '', mobile_number: '', password: '', country: 'US', agreed: false }
type SignupState = {
  details: SignupDetails
  setDetails: Dispatch<SetStateAction<SignupDetails>>
  sentTo: string
  setSentTo: Dispatch<SetStateAction<string>>
  resendAt: number
  setResendAt: Dispatch<SetStateAction<number>>
  errors: Record<string, string>
  setErrors: Dispatch<SetStateAction<Record<string, string>>>
}
const Context = createContext<SignupState | null>(null)

export function SignupProvider({ children }: { children: React.ReactNode }) {
  const [details, setDetails] = useState(EMPTY_DETAILS)
  const [sentTo, setSentTo] = useState('')
  const [resendAt, setResendAt] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  return <Context.Provider value={{ details, setDetails, sentTo, setSentTo, resendAt, setResendAt, errors, setErrors }}>{children}</Context.Provider>
}

export function useSignupState() {
  const state = useContext(Context)
  if (!state) throw new Error('SignupProvider is required')
  return state
}
