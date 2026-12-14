'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import type { CountryCode } from 'libphonenumber-js/min'
import { SUPPORTED_COUNTRIES } from './signup-countries'
import s from './agent-auth.module.css'

export default function CountryPicker({ value, disabled, onChange }: { value: CountryCode; disabled: boolean; onChange: (country: CountryCode) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const listId = useId()
  const selected = SUPPORTED_COUNTRIES.find(country => country.code === value)!
  const term = query.trim().toLowerCase().replace(/^\+/, '')
  const countries = SUPPORTED_COUNTRIES.filter(country => `${country.name} ${country.code}`.toLowerCase().includes(term) || country.dial.startsWith(term))

  useEffect(() => {
    if (!open) return
    search.current?.focus()
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open, listId])

  function choose(country: CountryCode) {
    onChange(country)
    setOpen(false)
    trigger.current?.focus()
  }

  return <div ref={root} className={s.country} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false)
  }} onKeyDown={event => {
    if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false); trigger.current?.focus() }
  }}>
    <button ref={trigger} type="button" className={s.countryTrigger} disabled={disabled} aria-label={`Country code: ${selected.name} +${selected.dial}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} onClick={() => {
      setQuery(''); setActive(SUPPORTED_COUNTRIES.findIndex(country => country.code === value)); setOpen(!open)
    }}><span className={s.countryBadge}>{selected.code}</span><span>+{selected.dial}</span><ChevronDown size={14} aria-hidden="true" /></button>
    {open && <div className={s.countryPopup}>
      <div className={s.countrySearch}><Search size={16} aria-hidden="true" /><input ref={search} role="combobox" aria-label="Search countries" aria-autocomplete="list" aria-expanded="true" aria-controls={listId} aria-activedescendant={countries[active] ? `${listId}-${active}` : undefined} placeholder="Search country or calling code" value={query} onChange={event => { setQuery(event.target.value); setActive(0) }} onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          setActive(previous => Math.max(0, Math.min(countries.length - 1, previous + (event.key === 'ArrowDown' ? 1 : -1))))
        }
        if (event.key === 'Enter') { event.preventDefault(); if (countries[active]) choose(countries[active].code) }
      }} /></div>
      <div id={listId} role="listbox" aria-label="Countries" className={s.countryOptions}>{countries.map((country, index) => <button type="button" role="option" aria-selected={country.code === value} id={`${listId}-${index}`} key={country.code} tabIndex={-1} className={s.countryOption} data-active={index === active} onMouseDown={event => event.preventDefault()} onClick={() => choose(country.code)}><span className={s.countryBadge}>{country.code}</span><span className={s.countryName}>{country.name}</span><span className={s.countryDial}>+{country.dial}</span>{country.code === value && <Check size={16} aria-hidden="true" />}</button>)}</div>
      {!countries.length && <p className={s.countryEmpty} role="status">No countries found. Try another name or code.</p>}
    </div>}
  </div>
}
