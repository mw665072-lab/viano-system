"use client"
import { createContext, useContext } from 'react'
export const PageState = createContext<{ notFound: boolean; setNotFound: (value: boolean) => void }>({ notFound: false, setNotFound: () => {} })
export const usePageState = () => useContext(PageState)
