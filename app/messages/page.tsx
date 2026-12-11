"use client"

import React, { Suspense } from "react"
import { DesktopMessages } from "@/components/messages/workspace/desktop"
import { MobileMessages } from "@/components/messages/workspace/mobile"
import { useMediaQuery } from "@/components/messages/workspace/parts"
import { useMessagesPage } from "@/components/messages/workspace/use-messages"

/**
 * Messages: /messages[?month=YYYY-MM][&view=upcoming|client|sent][&id={itemId}].
 *
 * The month URL is the monthly SMS link's target, so the path and `month` parameter must stay as
 * they are; without `month` the server's current month (Eastern) is shown. Older links with
 * `item={id}` or `property={id}` still open that message (or that property's first one).
 *
 * 768px and up: a toolbar, then the queue, the selected message and the client, each scrolling on
 * its own. Phones: the list, and a message's own screen when the URL names one (`id`).
 */
function MessagesWorkspace() {
  const isDesktop = useMediaQuery("(min-width: 768px)")
  const m = useMessagesPage()
  return <div className="h-full font-manrope text-ink">{isDesktop ? <DesktopMessages m={m} /> : <MobileMessages m={m} />}</div>
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="h-full bg-page" />}>
      <MessagesWorkspace />
    </Suspense>
  )
}
