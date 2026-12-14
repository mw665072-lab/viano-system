# Properties Requiring Attention redesign

Implemented property cards at the 768px breakpoint, theme-token colors, shared system names/icons/urgency ordering, dynamic filters, property sorting, five-property progressive loading, skeletons, Retry, empty state, and accessible dismissal announcements. Dashboard/Home stays active. The mobile task header replaces the brand bar and retains the bottom tabs.

Filter (`type`), sort (`sort`), and expanded list size (`shown`) are stored in the URL and survive reload/back navigation. All cards are expanded; `shown` preserves the Show more state. Dismissing a system recalculates property urgency and can move that property in the list.

## Messaging and available data

- Message client opens Messages scoped to that property's client queue (`view=client&client=...&property=...`). The existing Messages workspace has no supported new-compose interface accepting all systems, so this change does not manufacture a combined draft or send any message.
- Scheduled messages come from the existing upcoming-touchpoints hook, using its 180-day window. The earliest returned message for the property replaces the primary action with Open scheduled message, using its ID and month. The source does not promise that this message covers every flagged system.
- Scheduled badges are hidden when the feed supplies no matching record, or is unavailable. Scheduling beyond this feed's window is unknown. Dates are hidden if invalid. No schedule is inferred from lifecycle tiers.
- Client names, address and location come directly from the requiring-action response. Missing client/location values and initials are omitted; no separate city/state data is invented. System names fall back to the shared type label when the API supplies no name.
- The feature-access check does not gate this page.

## Dismiss and Undo

Rows disappear immediately. Each dismissal has its own announced toast and five-second Undo window. Undo cancels the timer without calling the API. After five seconds, the existing dismiss POST runs and updates the shared requiring-action cache. A failed request restores the row and displays an error. Removing the last row removes the property card. Pending timers continue across client-side route navigation; a full browser reload during the window cancels an uncommitted action. The API also has a restore operation, but this delayed-commit implementation does not need it.

## Verification

- TypeScript check passed.
- Four browser scenarios passed: light/dark layouts and screenshots; filters/sorting/Show more URL persistence; delayed dismissal/Undo/API failure restoration; last-row removal/successful dismissal/error Retry.
- 16 shared system tests passed.
- Lint passed for the page, shared systems helper and browser tests. The shared layout retains its pre-existing `react-hooks/set-state-in-effect` error in its authentication effect; the changed layout lines only add route padding and the mobile header.

## Screenshots

These use explicit mocked API fixtures in browser tests, not invented production data. Desktop is 1440px wide and includes a scheduled message. Mobile is 390px wide, before and after Show more. All six were visually inspected.

| View | Light | Dark |
| --- | --- | --- |
| Desktop 1440 | [Light](../test-results-local/properties/attention-attention-screenshots-and-navigation-light/desktop-1440-light.png) | [Dark](../test-results-local/properties/attention-attention-screenshots-and-navigation-dark/desktop-1440-dark.png) |
| Mobile 390 top | [Light](../test-results-local/properties/attention-attention-screenshots-and-navigation-light/mobile-390-top-light.png) | [Dark](../test-results-local/properties/attention-attention-screenshots-and-navigation-dark/mobile-390-top-dark.png) |
| Mobile 390 after Show more | [Light](../test-results-local/properties/attention-attention-screenshots-and-navigation-light/mobile-390-more-light.png) | [Dark](../test-results-local/properties/attention-attention-screenshots-and-navigation-dark/mobile-390-more-dark.png) |
