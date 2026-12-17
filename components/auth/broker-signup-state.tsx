'use client'

import { createContext, useContext, useState } from 'react'
import { EMPTY_DETAILS } from './signup-state'

export const BROKER_DETAILS = { ...EMPTY_DETAILS, company_name: '' }
export const BROKER_STEPS = ['Details', 'Verify', 'Choose plan']
export const PLAN_ONBOARDING_PATH = '/broker/plans?onboarding=1'
export const COMPANY_NAME_LIMIT = 200
export const EMPTY_CODE = ['', '', '', '', '', '']

const initialChallenge = { destination: '', resendAt: 0, digits: EMPTY_CODE }

function useBrokerStateValue() {
  const [details, setDetails] = useState(BROKER_DETAILS)
  const [challenge, setChallenge] = useState(initialChallenge)
  const [errors, setErrors] = useState<Record<string, string>>({})
  return { details, setDetails, challenge, setChallenge, errors, setErrors }
}

const Context = createContext<ReturnType<typeof useBrokerStateValue> | null>(null)

export function BrokerSignupProvider({ children }: { children: React.ReactNode }) {
  return <Context.Provider value={useBrokerStateValue()}>{children}</Context.Provider>
}

export function useBrokerSignupState() {
  const state = useContext(Context)
  if (!state) throw new Error('BrokerSignupProvider is required')
  return state
}
