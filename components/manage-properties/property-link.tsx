"use client"

import type { ComponentProps, MouseEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { propertyHref } from '@/lib/properties-view'

/** From this width the client list and the property sit side by side (workspace.css). */
export const isTwoSided = () => window.matchMedia('(min-width:1100px)').matches

/** Opens a property: beside the client list on a wide screen, on its own page on a small one. */
export function PropertyLink({ propertyId, list = '', ...props }: { propertyId: string; list?: string } & Omit<ComponentProps<typeof Link>, 'href'>) {
    const router = useRouter()
    const open = (event: MouseEvent<HTMLAnchorElement>) => {
        if (!isTwoSided() || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        router.push(propertyHref(propertyId, list, true))
    }
    return <Link {...props} href={propertyHref(propertyId, list, false)} onClick={open} />
}
