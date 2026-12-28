# Changelog

## 2026-12-28 - Broker portal redesign (Phase 4 scope)

Branch: `feat/broker-portal-redesign`. Needs the backend branch of the same name; deploy the backend first.

- New menu and page headings. The dashboard shows seats, active and stored properties, clients, touchpoints due and overdue, clients to check in with, the agent roster and plan limits.
- New read-only pages: an agent's desk (`/broker/agents/[id]`) and the team's touchpoints (`/broker/touchpoints`). Neither shows message text or a way to send.
- New remove-and-reassign page (`/broker/agents/[id]/reassign`): choose clients by hand, pick an agent who has room, review what will happen, then remove the agent once no active clients remain.
- Agents page has search, client and touchpoint counts, and the invite form in a dialog. Clients page adds last contact and, for stored clients, when and why.
- `/broker/activity` combines pending changes and history. `/broker/operations` and `/broker/history` redirect to it.
- Stored clients offer Reactivate only, because reassigning a stored property also makes it active.
- Fixed brokerage dates showing the day before in time zones ahead of UTC.
- Not included, by scope: insights, AI recommendations, nudges, resale, equity, book value, Listing Watch, Shield, export and undo.

## 2026-12-02 - Nearby event suggestions for scheduled reconnects

- Added an event panel to existing relationship check-in cards: choose 10/25/50 miles, search around the scheduled reconnect, review linked sources, confirm relevance and add an event to the draft.
- Displays event dates, venue-local time, address, straight-line distance and matched interests. Requires source review before selection; preserves normal check-in fallback and does not send or add a touchpoint.
- Handles preparation-window limits, stale selections, disabled discovery, empty/partial results and server cooldown/access errors. Reloads and prepares the draft after changes.
- Requires backend migration `9d0e1f2a3b4c`, valid backend provider credentials and opt-in local-event flags. No frontend keys. Existing OpenAI key failed live authentication and Ticketmaster was not configured; live provider verification remains pending.
- Validation: TypeScript and focused ESLint passed; three new Playwright browser scenarios passed (review/select/fallback, mobile empty/cooldown, future-date guard), plus four existing celebration scenarios. Desktop screenshot inspected.

## 2026-12-01 - Brokerage signup and company-funded test plans

Branch: `feat/phase4-brokerage-signup`.

- Added `/broker/signup` and `/broker/login` using dedicated backend auth endpoints, with required phone/email verification for new company owners. Shared auth components preserve the individual flow and safe return destinations.
- Added `/broker/register` for existing verified accounts and `/broker/plans` for provisional Starter ($99, 3 seats / 30 properties), Growth ($249, 10 / 150), Scale ($499, 25 / 500) and custom quote requests.
- Test activation requires explicit confirmation and a current revision. The UI states that no card is charged, access lasts 30 days, and live checkout is unavailable. Quotes persist without activating access; disabled activation and stale-revision errors are displayed.
- Agents see company-funded access and their allocation instead of individual upgrade prompts. Existing personal subscriptions remain visible with a reminder to review duplicate billing.
- Invitation tokens survive same-tab signup/login, with verified matching-email acceptance and explicit property enrollment retained. Tokens are removed from the URL and cleared on acceptance.
- Validation: 26 API/logic tests, 23 existing browser scenarios and 9 new brokerage scenarios passed across regression and focused runs. TypeScript, production build and focused ESLint passed; signup desktop and plans mobile screenshots were reviewed. Broad lint still reports six pre-existing shared layout/sidebar/API errors, verified against HEAD.
- Requires backend migration `8c9d0e1f2a3b`, `BROKER_MANAGEMENT_ENABLED=true` and, in test deployments only, `BROKER_BILLING_TEST_MODE=true`. Production billing integration and deployed authentication smoke tests remain pending.
- Added `playwright.local.config.ts` and a headed Chromium lifecycle walkthrough against the real local backend and disposable PostgreSQL, without mocked browser API responses. Validated signup/login, activation, invitations, agent funding and restrictions, allocation/downgrade limits, quotes, cancellation, explicit enrollment, read-only property records, store/restore/reassignment and removal. Clerk/OTP transport is stubbed and the existing property is seeded. HTML reports and traces are retained locally; see the backend `tests/manual/README.md` for setup.

## 2026-11-30 - Broker management

Branch: `feat/phase4-broker-management`.

- Added broker overview, roster/invitations, allocations, read-only portfolio/detail, settings, operation status and audit screens. Navigation uses current server membership/capabilities.
- Added verified-email invitation preview/acceptance and explicit agent consent to enroll selected confirmed properties. Personal properties are not automatically shared.
- Added revision-guarded previews and confirmation for batch store, activate and reassign operations. Show pending delivery/processing blockers and preserve inputs on recoverable conflicts.
- Added removal previews, capacity feedback, short-lived document links and permitted contact/assignment history. Private agent notes/amounts remain outside broker views.
- Read-only polling never sends client messages or starts provider work. Invitation links are shared manually. Responsive desktop/mobile layouts were reviewed.
- Requires backend migration `7b8c9d0e1f2a` after celebration migration `6a7b8c9d0e1f`, operator provisioning and `BROKER_MANAGEMENT_ENABLED=true`. Migrations were validated on disposable PostgreSQL; the configured application/test database has not been migrated by this work.
- Validation: all 26 API/logic tests and 23 browser scenarios passed (7 broker, 4 celebration, 12 onboarding), plus standalone TypeScript, targeted ESLint and production build. Final copy edits passed TypeScript, lint and all seven broker scenarios again.
- Staging authentication/storage/delivery smoke tests and custody/billing/retention review remain rollout steps. Pooled brokerage billing is outside this release.


## 2026-11-27 - Celebration calendar and outreach review

Branch: `feat/phase4-celebration-calendar`.

- Added `/messages/celebrations`, linked from Messages, with a reviewed 2027 shortlist and explicit grouping of the same client's properties.
- Show matching occasions from verified interests, annual capacity, planned/skipped occasions and contact history. Agents personalize messages before adding them to the queue.
- Added a celebration queue-card editor with optimistic revision checks and skip controls. Saving wording requires the current prepared draft to be reviewed again; copy remains separate from contact.
- No automatic client send or provider lookup. Fixed dates and the two-celebration/five-touchpoint budgets are enforced by the backend.
- Requires backend migration `6a7b8c9d0e1f`. Initial catalog has ten occasions; other years and the full source workbook are not automatically imported.
- Browser validation: all 16 tests passed, including four celebration tests and 12 existing onboarding tests. Standalone TypeScript, targeted lint, all 12 onboarding API/logic tests and the production build passed. Desktop/mobile screenshots were reviewed.


All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2026-11-27] — Structured property onboarding integration

### Added
- One review flow for manual drafts, individual PDF uploads, bulk intake and resumed drafts. Upload results retain their exact property and job IDs; additional reports attach to the same property.
- Durable extraction/processing status with bounded GET polling, cancellation on navigation and explicit retries using the replacement job ID. Confirmation starts processing through the backend confirmation endpoint only.
- Editable property details, explicit acceptance of extracted identity/system suggestions, separate system units, targeted improvements, replacement scope/year/material, private values/notes, and structured credit choices. Inspection dates and documents remain optional; inspection-based ages require a date.
- Searchable client-interest taxonomy, category counts, custom interests with parent context, school affiliations and pet names. Custom text stays unverified, duplicates are prevented, and related interests are never selected automatically.
- Confirmed properties expose saved improvement/interest counts and a link back to review details and edit interests.
- Automated onboarding contract tests and mocked Playwright browser scenarios. Browser tests use port 3100, fake authentication and intercepted APIs; they do not call storage, extraction, billing or paid providers.

### Changed
- Draft saves use `expected_revision` and send changed fields only. Server-owned metadata is excluded, and unchanged sale facts retain their provenance.
- Revision conflicts preserve local edits and offer an explicit comparison/rebase. Quota and ownership conflicts reload the server revision after the backend commits edits. Transferring an existing property requires a separate explicit confirmation.
- Legacy drafts opt into the structured flow explicitly and retain their previous notes for review. Confirmed legacy properties keep their existing controls.
- Unsaved edits warn before leaving; responsive review controls support mobile use. PDF validation, attachment limits and linked-document removal checks provide immediate feedback.

### Deployment and validation
- Requires the backend onboarding APIs and migration `4e5f6a7b8c9d`, followed by the verification/trial migration `5f6a7b8c9d0e` for the combined Phase 4 release. This frontend change does not apply migrations or enable provider flags.
- Run `npm test`, `npm run test:browser`, `npm run typecheck`, and `npm run build`. Install the test browser once with `npx playwright install chromium`.
- Validation: 26 API/logic tests and 12 browser scenarios passed, along with standalone TypeScript, targeted lint for the new flow/tests and the production build. Desktop and mobile review screenshots were inspected. Existing repository-wide lint issues remain outside this change.
- Before rollout, smoke-test authenticated staging uploads, durable storage, real extraction and generated reminders. Mocked UI/contract tests do not verify those deployed services.

## [2026-11-25] — Verification triggers and trial entitlements

### Added
- Property details (Manage Properties, Dashboard and Messages) now issue the explicit `open_property` verification command. Insurance update cards issue `insurance_review`; the verification panel provides `manual_refresh` when eligible.
- Typed verification command, status and request APIs, with JWT authentication. Requests poll with GET only, respect retry times, stop on terminal states or after 120 reads, and discard results after a property switch. React effect replay reuses the original command.
- Verification status shows saved-evidence reuse, last check, next lookup/retry, rollout-disabled and unavailable states, and links to open system reviews. Completed checks reload systems, permit notices and messages.
- Shared billing capabilities drive valuation, appreciation and verification locks. Upgrade and manage-billing actions use the backend's remediation field. Unknown access hides cached paid data and offers a retry; billing refreshes on focus, navigation, plan changes and paid-through boundaries.
- Isolated API/polling/entitlement tests: `node --test tests/phase4.test.mjs` (no provider calls).

### Changed
- Billing locks take priority over upload slots, including accounts below the free property limit. Basic inspection work, manual system controls and reminders remain available.
- Dashboard quota/touchpoint stats survive an unavailable paid opportunities endpoint. Valuation fetches wait for confirmed access; cached messages refresh when access changes.
- Manage Properties and Messages each mount one responsive detail panel, avoiding duplicate open commands from hidden desktop/mobile panels.
- The add-property screen handles structured manage-billing locks and rechecks eligibility after a successful plan change.
- Completed verification refreshes both the selected property's updates and the monthly message queue counts.

### Deployment and validation
- Pair with backend migration `5f6a7b8c9d0e` and the Phase 4 capabilities/verification APIs. Set frontend `NEXT_PUBLIC_API_URL` to that backend before building.
- Verification rollout remains controlled by backend `PROPERTY_VERIFICATION_TRIGGERS_ENABLED` and its allowlist/budget policy. Flag-off is a normal UI state. This frontend work does not apply migrations or enable providers.
- Production build, standalone TypeScript and 14 isolated tests pass. Existing repository lint violations remain; integration changes add none. Run `node node_modules/typescript/bin/tsc --noEmit --incremental false` separately because the existing Next.js configuration ignores TypeScript build errors.
- Before enabling the pilot, validate authenticated staging flows for paid/free/payment-held users, cached and fresh checks, review confirmation, property switching, and billing downgrade. No live provider validation was performed here.

## [2026-11-18] — Permit Checks & System Update Checks (pairs with backend PR #72)

Before messages that mention a system's age reach the Realtor, the backend checks PropertyLens building permits. When a permit suggests a system was replaced, Viano asks the Realtor with a **System Update Check** and holds the messages about that system until it's answered. Nothing changes for Realtors until the backend's permit checks are switched on, except the handling in "Prepare and Copy" below, which is needed as soon as the backend is deployed.

### Added
- **System Update Check card** (`components/messages/system-update-check.tsx`). It opens from the Messages list like any update, with the new kind badge "System update check".
  - **Shows** what PropertyLens found: permit number, status and its date, issue date, work description and any inspections on the permit, plus why Viano is asking (Scenario B: open permit; D: details not conclusive; A_shadow: a completed replacement Viano would have applied automatically).
  - **Yes, replaced:** a date (not in the future), "I only know the month", and an optional note. When the permit doesn't say which unit, the Realtor picks the system from the permit's candidates, with names loaded from the property's systems. Calls `POST /api/property/verifications/{id}/confirm`.
  - **No:** "Not replaced yet" (asked again in about 3 months, or sooner if the permit changes), "The permit is about something else" or "The permit isn't for this home" (not asked again unless the permit changes), with an optional note. Calls `.../reject`.
  - **If the system was changed** since the question was asked (409 `stale_revision`), the card explains it and offers **Confirm anyway** using the system's current revision.
  - **Once answered,** or closed because the age was updated another way, the card shows the outcome instead of the "withdrawn" banner. The list refreshes, and the held updates come back.
  - The message section becomes an optional **question for the homeowner** to copy. Mark contacted is hidden, since answering the question is the action.
- **Permit-check label** (`VerificationChip` in `components/messages/status-badges.tsx`) on updates that mention a system age, in the property's update list and on the card: "Permit-checked", "Permits not checked yet", "Permit check unavailable" or "On hold". The full wording is the tooltip. Nothing is shown for "based on the inspection", which is the usual case.
- **Automatic-update notice** on the property page (`components/manage-properties/detail/permit-notices.tsx`): "Viano updated the Roof from permit #…: replaced Sep 30, 2026". **OK** acknowledges it (`.../acknowledge`), and **Review or undo** opens the system's replacement history, where Undo already lives. Undoing closes the notice. Notices appear only once automatic updates are switched on.
- **API** (`lib/api.ts`):
  - `verificationAPI`: `confirm`, `reject`, `acknowledge`, `listForProperty`;
  - types `OutreachVerification`, `OutreachReview`, `PermitEvidence`, `VerificationOutcome` and `VerificationListItem`;
  - `verification` on list items and cards, and `review` on cards;
  - kind `system_update`;
  - `getVerificationErrorCode()` and `getApiErrorDetail()`.

### Changed
- **Prepare and Copy handle the two new 409s**:
  - `verification_pending`: the server is checking permits for this home and has started the check. The card shows "Checking permits for this home…" and retries quietly every 4 seconds, up to 8 times, then offers Try again. After a deploy, each update of the month gets this once before its first check, even with permit checks off.
  - `awaiting_review`: the update is on hold. The card explains why and hides the message, Copy and Mark contacted, and the list refreshes. A card already known to be on hold doesn't call Prepare at all.
- **Replacement history** (`history-modal.tsx`) shows where each reset came from ("From a permit (automatic)", "Confirmed by you (permit check)", "Entered manually"). It shows only the month (or year) when the exact day isn't known.
- `SystemResponse` now includes `revision` and `age_source`, and `ReplacementEventResponse` includes `source`, `anchor_precision` and `permit_record_id`. All are optional, so older backends still work.

### Notes
- Held updates are hidden from the month's list by the backend, and their System Update Check stands in for them, so the counts already match what the Realtor sees.
- Every new field is optional, so this build also works against a backend without permit checks.

## [2026-11-05] — Monthly Message Queue (pairs with backend PRs #66–#71)

### Added
- **Messages area** for the monthly message queue. Realtors now get one text a month that links here, instead of up to three texts per touchpoint.
  - **Laid out like Manage Properties.** The month's properties fill a list panel, and selecting one narrows the list and opens that property's updates beside it. On phones the property opens as a full-screen overlay, and an update opens its card on top.
  - **Month list** (`app/messages/page.tsx`, `components/messages/property-queue-list.tsx`; `/messages?month=YYYY-MM` is the SMS link target):
    - shows "N updates across M properties" with Overdue and New counts, a ‹ month › switcher and a link to Recently contacted;
    - has search, an All Status / Overdue / New filter and pagination;
    - lists each property with its homeowner's initials, address, update count, next date and a View/Hide Updates toggle;
    - without `?month=`, the server picks the current month (Eastern) and the URL is rewritten to include it;
    - an invalid month shows an error with a link to the current month.
  - **Property updates panel** (`components/messages/property-updates-panel.tsx`):
    - opened with `?property={id}`, so the phone's back button closes it;
    - lists the property's updates for the month in date order, each with a date tile, kind, title, a two-line "why it's due", and Overdue/New badges;
    - a transferred or someone else's property shows a friendly not-found state;
    - `/messages/property/{id}?month=…` redirects here, so older links still work.
  - **Recently contacted** (`app/messages/contacted/page.tsx`):
    - uses the same list panel, with search and pagination, showing the last 50 contacted updates, newest first, across months;
    - rows whose update has left the schedule are shown muted and can't be opened.
  - **The card** (`components/messages/message-card.tsx`). Opened with `?item={id}`, so the phone's back button closes it and cards can be linked. It's a bottom sheet on mobile and shows "why it's due" and the homeowner message.
    - It prepares a missing or stale draft automatically, once per open.
    - **Copy message** copies the text returned by the server, never the text on screen, and works on iOS Safari. Copying records nothing. If the draft changed, the card shows the updated text for review and does not copy it.
    - Anniversary updates show the card image, loaded lazily.
    - Withdrawn updates show a banner and hide copy and contact.
- **Mark contacted** (`components/messages/mark-contacted.tsx`). Records the date the Realtor actually reached the homeowner, using a native date picker that defaults to today and won't accept future dates. Repeating it with the same date is harmless. A different date shows "Already marked contacted on …", and a future date (possible around midnight, Eastern) is explained. The list refreshes, so the update leaves pending.
- **Contractor recommendations on request** (`components/messages/recommendations-section.tsx`). Fetched only when the Realtor taps the button, one request per tap. The list (rating, phone, website, address) and **Copy recommendations** are kept in component state only, never in browser storage, because Google Places terms forbid storing place details.
- **Outreach API** (`lib/api.ts`): `outreachAPI` (`getMonth`, `getPropertyMonth`, `getCard`, `prepare`, `copy`, `complete`, `getRecommendations`, `getContacted`), the `Outreach*` types, and `getOutreachErrorCode()` for branching on 409/422 codes.
- **Helpers**:
  - `lib/outreach-dates.ts`: date-only parsing and formatting that avoids the UTC "one day early" bug, and month arithmetic on `YYYY-MM` strings. It also has `copyFromServer()`, an iOS-safe copy of fetched text that makes one request and falls back to a press-and-hold copy when the clipboard is blocked.
  - `lib/use-keyed-request.ts`: fetches by key, ignores late responses, and derives the loading state.
- **Return to the page after login.** A logged-out visit to any app page (e.g. the SMS link) goes to `/login?next=…`, then back to that page. Session expiry in `apiRequest` does the same. `safeNextPath()` accepts only same-site paths, rejecting absolute URLs, `//host`, backslashes, control characters (`/\t/host`) and auth pages, so `next` can't be used as an open redirect.

### Changed
- **Sidebar**: new **Messages** item after Dashboard, highlighted on every `/messages*` page.
- **Header**: titled "Messages" on the Messages pages, with the Add Property action on `/messages`.
- **Dashboard**: "View Touchpoints" now opens `/messages`. The stat value is unchanged.
- **Login** uses `router.replace`, so Back doesn't return to the login form.

### Notes
- The Upcoming Touchpoints and Recent Alerts pages and `AlertDetailModal` are unchanged. The new card doesn't use `GET /api/property/touchpoints/{id}`, which calls Google Places on every open.
- A contact date can't be undone or corrected yet (no backend endpoint).
- The Sign up link doesn't carry `next`, so a brand-new account still lands on the dashboard.

## [2026-11-04] — Property Quota Hardening (pairs with backend `fix/quota-hardening`)

### Added
- **Upload slots** (`lib/property-quota.ts`, `lib/use-upload-quota.ts`). Unconfirmed drafts now block new uploads, so uploads are capped at `upload_slots` (`remaining − pending_drafts`), not `remaining`. Shared helpers `usedProperties()`, `uploadSlots()`, and `pendingDrafts()` fall back to `total_properties` / `remaining` / `0` when the new fields are missing, so the UI works against both the old and the new backend. `useUploadQuota()` loads the quota and works out what's blocking uploads.
- **One limit notice for every limit case** (`components/billing/plan-limit-notice.tsx`): **Subscribe** (402, `requires_subscription: true`), **Upgrade plan** (402, active subscriber), **Update payment method** (402, `past_due`, which opens the Stripe portal), and **Review drafts** (drafts fill the slots; links to `/manage-properties?status=Draft`). The 402 cases are told apart with `subscription.status` from `GET /api/billing/status`.
- **Delete drafts in bulk review** (`components/manage-properties/bulk-upload`). Each draft has a delete action, and "Remove Selected" now really deletes the selected drafts (`DELETE /api/property/my-properties/{id}`) after a confirmation. The quota is refetched afterwards. Previously it only cleared the selection.
- **Draft status filter + deep link** on Manage Properties: a "Draft" option in the status dropdown, and `?status=Draft` pre-selects it.
- **Property usage on the profile subscription card**: "X of Y used", from `active_properties`.

### Changed
- **Single PDF upload** checks the quota first. The drafts or limit banner appears and Upload is disabled when there are no slots. It now handles the new `402` / `400` before the upload is accepted (it used to always get `202`). After a `400`, the app refetches the quota instead of parsing the error text.
- **Bulk upload** limits the file picker to `upload_slots` (extra files aren't added), shows "N of M used · K drafts", and handles `402` / `400` the same way. Files in `failed_s3_upload` explain that their draft still uses a slot and link to the drafts list.
- **Confirm keeps the form on 402.** The backend now saves the edits before rejecting, so the review form stays filled with a note to confirm again after upgrading. Single confirm (PDF review and bulk review) shows the limit notice in place.
- **"Confirm Selected" stops at the first 402.** Confirms already run one at a time. Unconfirmed drafts stay selected so the user can retry after upgrading. Confirm and delete buttons are disabled while a bulk confirm is running.
- **Manual create** shows the limit notice on a `402` instead of a raw message.
- **Dashboard "Active Properties"** shows the draft count next to plan usage.
- `BillingError` now extends `ApiError` (status 402) and carries `requiresSubscription`. Multipart upload errors no longer show `[object Object]` when `detail` is an object.

### Notes
- `failed_s3_upload` items only include `filename` and `error`. A per-file "Retry" needs the backend to return `property_id` for each item. Until then, users fix those drafts from the drafts list.

## [2026-07-14] — Billing Lifecycle: Downgrade Guard, Cancel & Payment States

### Added
- **In-app cancel subscription** (`app/profile/page.tsx`). A "Cancel subscription" link on the subscription card (hidden once already cancelling) opens a confirmation modal that states the access-until date and what happens to scheduled messages, then calls `billingAPI.cancel()` and refreshes billing status. The card immediately reflects the cancelling state.
- **Downgrade-blocked step in the plan modal** (`components/billing/upgrade-modal.tsx`). When a downgrade is rejected with `409` because the portfolio exceeds the target plan, the modal shows a dedicated "Too many properties" step — *delete N properties to switch* (with current count vs. target limit) — plus a **Manage properties** action and **Back to plans**. Applied to both the preview and confirm calls.
- **Payment-failed handling on Add Property** (`app/manage-properties/add-properties/page.tsx`). When `can-add-property` returns `past_due`, the limit screen becomes **"Payment Required"** with an **Update Payment Method** button that opens the Stripe portal. A subscribed user at their plan limit now also gets an **Upgrade Plan** CTA (previously a dead end).
- **Billing-state banners on the profile subscription card** (`app/profile/page.tsx`): a red **Payment failed** banner (`past_due`), an amber **Plan cancels on {date}** banner (`cancel_at_period_end`), and an info **N messages paused** banner from `suspended_message_count`. The active-plan card and detail row recolor/relabel to "Cancelling" / "Access until" when a cancel is pending.
- **New billing types** (`lib/api.ts`): `cancel_at_period_end` and `billing_hold` on `SubscriptionResponse`; `suspended_message_count` on `BillingStatusResponse`; new `CanAddPropertyResponse` (with `past_due`), `DowngradeBlocked`, and `BillingHold` types. `billingAPI.canAddProperty()` is now typed with `CanAddPropertyResponse`.

### Changed
- **Cancellation is surfaced via `cancel_at_period_end`, not status.** Because the backend keeps a cancelling subscription as `status: "active"`, all cancel-state UI keys off `cancel_at_period_end` (the previous `"canceling"` status no longer exists).

### Notes
- Undoing a pending cancellation still happens through the Stripe Billing Portal (the `customer.subscription.updated` webhook restores the paused messages); no in-app "Resume" button yet.
- Plan downgrades are expected to be disabled in the Stripe Billing Portal, so all plan switching flows through the in-app modal where the property-limit guard is enforced.

## [2026-07-02] — Touchpoint Detail Modal & Phone Country Selector

### Added
- **Touchpoint / alert detail modal** (`components/touchpoints/alert-detail-modal.tsx`). Clicking a row in Upcoming Touchpoints, the Recent Alerts page, or the dashboard Recent Alerts widget now opens a modal (previously the rows did nothing). It shows the full, **send-ready** client message (placeholders resolved) with a copy button, the agent "why this matters" context, recommended local contractors (name, rating, address, click-to-call phone, website), and the property CMA (value, range, confidence, last sale) — so agents get the exact message plus contractor/CMA info on screen even when texts are off, saving SMS/email cost. Portal-rendered with body-scroll lock and Escape-to-close.
- **Anniversary card in the modal.** For card-eligible home-anniversary touchpoints, the personalized card image loads lazily with its own skeleton state and an "Open full size" link; a failure shows a retry.
- **Upcoming Touchpoints list page** (`app/upcoming-touchpoints/page.tsx`). Full-width, paginated (15/page) list of the next 180 days of scheduled touchpoints, with clickable rows/cards that open the detail modal. The dashboard "Upcoming Touchpoints" stat card now links here (previously `/#`).
- **Text Alerts toggle in the sidebar** (`common/sidebar/index.tsx`). A message-icon card with an on/off switch bound to the agent's SMS consent, so opt-in/out is one tap from anywhere in the app.
- **Shared SMS-consent context** (`common/sms-consent/sms-consent-provider.tsx`, mounted in `app/layout.tsx`). Single source of truth for `sms_consent` (read once from `/user/me`, re-fetched on login/account switch) with an optimistic toggle + rollback. The sidebar and profile "Text Alerts" toggles now stay in lockstep in real time instead of drifting until reload.
- **Country-code phone selector** (`components/ui/phone-input.tsx`). Reusable `PhoneInput` with a searchable country dropdown defaulting to US (+1), plus `toE164`, `isValidPhone`, and `parsePhone` helpers. Adopted on signup and in the profile Edit Phone flow; numbers are submitted as E.164 (e.g. `+17274234870`), and the profile edit modal splits a stored number back into country + national parts to pre-fill correctly.
- **Touchpoint detail API** (`lib/api.ts`): `propertyAPI.getTouchpointDetail()` → `GET /api/property/touchpoints/{message_id}` and `propertyAPI.getAnniversaryCard()` → `GET /api/property/touchpoints/{message_id}/anniversary-card`; new `TouchpointDetailResponse` (with resolved `client_message` + `anniversary_year`), `ContractorReferral`, and `AnniversaryCardResponse` types.

### Changed
- **Detail-modal loading uses skeletons, not spinners** — a layout-matching skeleton for the message body and a card-shaped skeleton while the anniversary image generates.
- **Recent Alerts (page + dashboard widget)** rows/cards are now clickable to open the modal; the thumbs-up/down feedback buttons call `stopPropagation` so giving feedback doesn't also open the modal.
- **Profile "Text Alerts" toggle** now reads/writes the shared consent context (behavior unchanged, but synced with the sidebar).

### Fixed
- **Non-technical error messages on signup & profile.** Both pages route API failures through `getFriendlyErrorMessage`, so raw/technical strings (and Clerk-style validation payloads) are shown to users as plain language instead of `instanceof Error ? err.message` dumps.
- **Username rule checked earlier in signup.** The "letters, numbers, hyphens, and underscores only" rule is now validated when advancing from step 1, instead of only surfacing at the final submit on the password step.
- **Anniversary card no longer shows the wrong property's image.** A slow image-generation request could resolve late and paint onto a different message after quickly switching rows; the modal now discards any async result (detail or card) that doesn't match the currently open message.

## [2026-06-21] — TCPA SMS Consent

### Added
- **SMS alert consent capture.** Agents now give express opt-in consent to receive automated property-alert text messages, captured in the UI before any SMS is dispatched (the backend sends nothing until `sms_consent = true`). Opt-in only — STOP/opt-out is handled by Twilio and the backend, not the frontend.
- **Consent API** (`lib/api.ts`): `authAPI.setSmsConsent()` → `POST /api/auth/user/me/sms-consent`; new `SmsConsentRequest`/`SmsConsentResponse` types; `sms_consent` added to `UserResponse` (read from `GET /api/auth/user/me`); and a single shared verbatim `SMS_CONSENT_TEXT` constant used as both the on-screen copy and the stored `consent_text` audit string.
- **Signup consent checkbox** (`app/signup/page.tsx`). An unchecked (TCPA affirmative opt-in) checkbox with the verbatim disclosure on the final step. Signup is not gated on it.
- **Settings/profile "Text Alerts" toggle** (`app/profile/page.tsx`). A toggle bound to `sms_consent` from `/user/me`, with optimistic update, rollback on error, and on/off status copy; flipping it calls `setSmsConsent({ consent })`.
- **Phone-change re-affirm** (`app/profile/page.tsx`). After a successful OTP-verified phone update, an *existing* opt-in is re-affirmed for the new number (`consent: true`), which clears any prior Twilio STOP so alerts resume. A user who never consented is never auto-opted-in.

### Fixed
- **Signup opt-in no longer lost when signup returns no access token.** The consent POST previously sat inside the `if (response.access_token)` branch, so when signup returned no token (the user logs in afterward) the checked box was dropped silently. The opt-in is now persisted (email-tagged) via new `setPendingSmsConsent`/`clearPendingSmsConsent`/`flushPendingSmsConsent` helpers in `lib/api.ts` and flushed to the consent endpoint on the user's next successful login (`app/login/page.tsx`), as well as immediately when a token is available.

### Notes
- Consent copy is shown verbatim and stored for the audit trail; confirm final wording (including any carrier-required "Msg & data rates" / "Reply STOP HELP" language) with legal/compliance before launch.
- `GET /user/me` exposes `sms_consent` only (not `sms_opted_out_at`), so the UI cannot yet distinguish "never consented" from "consented then texted STOP"; no STOP-based banner is shown pending a backend field.

## [2026-06-21] — Agent-to-Agent Property Conflict & Transfer

### Added
- **Property conflict confirmation on Add Property.** Confirming a draft whose address is already registered to another agent's active plan now surfaces the backend `409` as a modal showing the verbatim prompt and the existing vs. your inspection dates, instead of failing. When `can_override` is true a **"Yes, my buyers purchased this"** action re-confirms with `confirm_conflict: true` (transferring the registration); when false the modal explains the inspection on file is the same or newer and offers only **"Got it"** (set a newer inspection date and retry). Endpoint: `POST /api/property/my-properties/{id}/confirm`.
- **Takeover warning on the success screen.** When a transfer terminates the previous agent's plan, the backend `warning` (e.g. Twilio messages already dispatched that cannot be recalled) is shown on the Add Property success screen.
- **Transferred-property display.** A property handed to another agent now renders read-only for the previous agent: a **"Transferred"** pill in the clients list, a **"Transferred on {date}"** badge in the detail header, and all mutating controls hidden (Edit, Delete, Add System, Reset/Edit/Delete System, Set Age, History/Undo). The report **Download** remains available.
- **`ApiError` class** (`lib/api.ts`) thrown by `apiRequest` for all non-OK responses, carrying the HTTP `status` and parsed `detail` alongside a human-readable `message`. It extends `Error`, so existing `instanceof Error` / `.message` handling is unchanged.
- New types: `PropertyConflict`, `TerminatedProperty`; `confirm_conflict` on `ConfirmPropertyRequest`; `ownership_transferred`, `terminated_properties`, and `warning` on `ConfirmPropertyResponse`; `status` (`"active" | "transferred"`) and `transferred_at` on `PropertyResponse`.

### Fixed
- **`[object Object]` error banner on confirm.** `apiRequest` previously did `error.detail || error.message` and threw `new Error(<object>)`, stringifying a structured `detail` (such as the conflict body) to `"[object Object]"`. It now extracts a readable message from a string, an object (`message`/`prompt`/`detail`/`error`), or a FastAPI validation-array detail, and preserves the raw payload on `ApiError.detail`. Applies to every endpoint, not just confirm.
- **Expected conflict no longer logged as an error.** The handled `409` conflict was passed to `console.error`, which Next.js 16 dev surfaces as a red "Console ApiError" overlay even though the modal handled it correctly. Logging now runs only in the unexpected-error branch.

## [2026-06-21] — Add Property UX & Skeleton Loaders

### Added
- **Skeleton loaders app-wide.** New self-theming `Skeleton` component (`components/ui/skeleton.tsx`, light `bg-gray-200` / dark `bg-white/10`). Replaced data-fetch loading spinners with layout-matching skeletons across the dashboard widgets (stat cards, Requiring Attention, Top Appreciating, Recent Alerts, property list), the dedicated list pages, Manage Properties (clients list + detail panel), the Profile page, Bulk Upload (quota check), the history modal, the billing success page, and the Add Property draft-load. In-button submit spinners (Log In, Confirm, Save, Delete, etc.) intentionally remain spinners.
- **Editable bulk-upload review.** Each draft's extracted fields — Address, Client Name, City, State, ZIP Code, and Inspection Date — are now editable inputs, pre-filled from the extracted data and submitted (per-draft and bulk) instead of the raw extracted values.

### UI Changes
- **Bulk-upload "missing document" clarity.** The optional second-document upload now names the specific complementary document (4-Point Inspection vs Home Inspection) derived from the draft's primary `doc_type`, uploads it with the correct type, and renders the chosen file as a proper card (type label + size) — replacing the generic "Upload 4-Point or Home Inspection".
- **Bulk-upload results cleanup.** Removed the "Upload Complete" summary stat cards and the redundant "Draft Properties" heading (failure counts still surface in their dedicated sections).
- **Add Property page is now full-bleed.** Removed the redundant in-card "Add New Property" title and the rounded "card-on-gray" container; the page now fills the full width and height of the content area as a single white (dark `#1a1a1a`) surface, with no gray gutters or collapsing height on short content.
- **Flow tabs hidden on review pages.** The Upload PDF / Bulk Upload / Manual Entry tabs are hidden once you're reviewing extracted data (PDF review step or bulk results), preventing an accidental tab switch from discarding in-progress review.

### Fixed
- **Draft open no longer flashes the upload UI.** Opening a draft property (`?draft=`) previously rendered the PDF upload step while the draft loaded, then snapped to the review page. The page now starts in the review step and shows a skeleton/loading state until the extracted data is ready.

## [2026-06-21] — Light/Dark Theme

### Added
- **Light/Dark theme toggle.** New `ThemeProvider` + `useTheme()` (`common/theme/theme-provider.tsx`) persist the choice to `localStorage` and toggle a `.dark` class on `<html>`; a no-FOUC inline script in `app/layout.tsx` applies the stored theme before paint (`suppressHydrationWarning`). New Sun/Moon `ThemeToggle` component (`common/theme/theme-toggle.tsx`) placed in both the header and the sidebar.

### UI Changes
- **App-wide dark theme.** Added `dark:` variants across the app on a consistent convention (page `#0f0f0f`; cards `#1a1a1a` with `white/10` borders; subtle `white/5`–`white/10` surfaces; `gray-300`/`gray-400` text; translucent status tints `X-500/15`): dashboard (stat cards plus the Requiring Attention, Top Appreciating, and Recent Alerts widgets), Manage Properties (page, clients list, detail panel), the Add Property flow (add-properties page, bulk-upload, negotiated-wins-form), all system modals (reset, set-age, add-manual, add-defaults, edit, delete, history), the Profile page, the three dedicated list pages (`/requiring-action`, `/top-appreciating-properties`, `/recent-alerts`), and shared UI (`status-badge`, `otp-input`).
- **Recent Alerts page feedback** now matches the dashboard widget: a "Feedback" column with a "Was this helpful?" label and icon-only thumb buttons (replacing the text "Yes / No" pills), in both the desktop table and mobile cards.
- **Login & Signup pages are permanently dark** regardless of the toggle — hardcoded dark colors plus a scoped `dark` root that also darkens the `OTPInput`; inputs restyled to the dark surface with orange focus rings, and a `input:-webkit-autofill` override in `app/globals.css` stops the browser's light autofill background from overriding dark inputs.
- **Default property image** replaced and repointed app-wide to `property-default-v2.png` (versioned filename busts browser/CDN image caches); old asset removed.
- **Favicon** switched to the Viano logo via the App Router file convention (`app/icon.png`); removed the stock `app/favicon.ico` and the `metadata.icons → /V.png` entry.

## [2026-06-21]

### Added
- **Edit System** modal in the property detail panel. Edits a system's `system_type`, `name`, `brand`, and tankless flag (water heaters); only changed fields are sent, empty string clears name/brand. Calls `PUT /api/property/my-properties/{propertyId}/systems/{systemId}`.
- **Delete System** confirmation modal. Destructive confirm dialog warning that the system, its replacement history, and pending alerts are removed (plus the same-day Twilio caveat). Calls `DELETE /api/property/my-properties/{propertyId}/systems/{systemId}`.
- New Systems API methods `systemsAPI.editSystem()` and `systemsAPI.deleteSystem()`, with new types `EditSystemRequest`, `EditSystemResponse`, `DeleteSystemResponse`.
- Per-system **Edit** (pencil) and **Delete** (trash) icon buttons next to "Reset System" in each system row, plus an **"Add System"** button in the System Age & Lifespan header (visible whenever the section renders, not just the empty state).

### UI Changes
- **App-wide orange theme.** Changed the `--primary` and `--ring` design tokens from navy `#00346C` to orange `#E8730A` (`app/globals.css`), recoloring all default buttons and focus rings. Swept remaining hardcoded navy/blue accents to the orange palette across the Add Property flow (`add-properties` page, bulk-upload, negotiated-wins-form) and the system modals (reset, set-age, add-manual, add-defaults, edit, history).
- **Shared header (`PageHeader`) redesign.** Bold title, removed the placeholder notification bell on all pages, and an orange "Add New Property" pill driven by `actionLabel` (now shown on Dashboard, Profile, and Manage Properties). Mobile bar enlarged the logo and added a compact orange add button + larger hamburger.
- **Sidebar bottom section** consolidated into a single profile card (avatar, name, role) with a dark-themed menu (Profile / Log Out) that opens on hover or click and aligns above the card; background tightened to `#1F1F1F` and active/accent colors to `#E8730A`.
- **Manage Properties page redesign.** Clients list and detail panel are now separate rounded white cards on a gray background; search + status filter moved into the Clients panel (top toolbar removed); rows show full address + city/state and a "View / Hide Details" toggle; table-style columns when the detail panel is closed; redesigned pagination (orange active page, Previous/Next).
- **Property detail panel** restyled to the new design: photo/initials header with icon action buttons, orange "Current Home Value" card, pill-based info grid (Viano Activated / Property Type / Inspection Date wired to the property endpoint), redesigned System Age & Lifespan rows, and a single continuous white card with Property Insights.
- **Profile page** restyled to match the new design: rounded cards on gray, larger profile card with orange "Edit Profile" button (avatar pencil removed), Quick Stats with progress bars, and table-style Audit History. Existing billing and OTP verification flows retained.
- **Dashboard restyle.** Top stat cards use neutral gray icon circles, dark values, gray-pill "View …" buttons with orange arrows, and a custom sparkle icon for Top Appreciating. Section headers (Needs Attention, Top Appreciating, Recent Property Alerts) updated with themed icons, `#6E6355` titles, and gray-pill "View All →" buttons.

## [Unreleased]

### Added
- **Dashboard stat cards now display real API data** instead of dummy values.
  - **Active Properties**: Integrates `GET /api/property/bulk-upload/quota` to show `current_count` and `max_allowed` with a green progress bar showing plan usage percentage.
  - **Upcoming Touchpoints**: Integrates `GET /api/property/upcoming-touchpoints?days=180` to display the real `count` from the API.
  - **Top Appreciating Properties**: Integrates `GET /api/property/opportunities` to display `total_opportunities` from the appreciation API.
- **Property Opportunities API integration** (`lib/api.ts`):
  - New types: `PropertyOpportunityItem`, `PropertyOpportunitiesResponse`.
  - New method: `propertyAPI.getOpportunities()` → `GET /api/property/opportunities`.
  - Returns appreciated properties only (current price > last sale price), sorted by highest gain first, with formatted gain like `+$142K`.
- **Upcoming Touchpoints API integration** (`lib/api.ts`):
  - New types: `UpcomingTouchpointItem`, `UpcomingTouchpointsResponse`.
  - New method: `propertyAPI.getUpcomingTouchpoints(days)` → `GET /api/property/upcoming-touchpoints?days={days}`.
- **Dedicated full-width list pages** for each dashboard section with pagination (15 items per page):
  - `/requiring-action` — Full list of properties requiring attention with dismiss functionality.
  - `/top-appreciating-properties` — Full list of appreciating properties with ranked badges.
  - `/recent-alerts` — Full list of scheduled property alerts with feedback buttons.
  - Each page uses a clean full-width layout: single title with gray count badge, no outer card wrapper, edge-to-edge rows with light dividers.
- **Dashboard section "View All" links** now route to the new dedicated pages instead of `/manage-properties`.
- **Async upload-and-extract (Phase 1 API)**: Single PDF upload now handles the `202 Accepted` response with background polling for the draft property.
  - `propertyAPI.uploadAndExtract()` accepts `202` status and throws `BillingError` on `402`.
  - New `propertyAPI.pollForNewDraft(maxAttempts, intervalMs)` helper polls `/my-properties` until the newest draft appears.
  - New `BillingError` custom error class for subscription-related failures (HTTP 402).
  - Processing indicator with descriptive status message shown during background polling.
  - Graceful timeout message if draft does not appear within 60 seconds.
- `failed_s3_upload` display in bulk upload results: new stat card and failure list section for S3 upload errors.
- `created_at` optional field on `PropertyResponse` for sorting drafts by creation time.
- **Bulk Property Upload** feature for uploading multiple PDF inspection reports at once.
  - New "Bulk Upload" tab in Add Properties page alongside "Upload PDF" and "Manual Entry".
  - Quota checking on mount with display of remaining uploads (e.g., "You can upload 12 more properties").
  - Multi-file selection with PDF validation and per-file document type selector (4-Point / Home Inspection).
  - Expandable review accordion for each draft showing extracted property details (address, client, city, state, ZIP, inspection date).
  - Per-draft editing: add Negotiated Wins and upload optional second document before confirming.
  - Checkbox selection for individual drafts with "Select All / Deselect All" toggle.
  - Bulk confirm selected properties or confirm individually with one click.
  - Remove selected drafts from the list before confirmation.
  - Results summary showing successful drafts, extraction failures, and draft creation failures with counts.
  - Confirmed properties section with link to view in Properties list.
  - New API methods: `propertyAPI.getBulkUploadQuota()` and `propertyAPI.bulkUploadAndExtract()`.
  - New types: `BulkUploadQuotaResponse`, `BulkUploadItem`, `BulkUploadFailedItem`, `BulkUploadResponse`.
  - New component: `components/manage-properties/bulk-upload/index.tsx`.
- OTP-based email and phone verification across signup, profile, and phone update flows.
  - Signup: New 3-step wizard (Account Info -> OTP Verification -> Password). Phone OTP is required; email OTP is optional and gracefully falls back to phone-only when the email channel is unavailable.
  - Profile: Verification status badges next to email and phone. "Verify" buttons open OTP modals with 6-digit input, resend countdown timer, and inline error handling.
  - Phone Update: Changing phone number in Edit Profile now triggers an OTP-gated flow via `request-otp` -> `confirm-update` endpoints.
  - Reusable `OTPInput` component: 6-digit auto-focusing input boxes with paste support, backspace navigation, and keyboard arrow key handling.
  - New auth API methods: `sendPreRegisterOTP`, `sendEmailOTP`, `verifyEmailOTP`, `sendPhoneOTP`, `verifyPhoneOTP`, `requestPhoneUpdateOTP`, `confirmPhoneUpdate`.
- Property Systems management in Manage Properties detail panel. Agents can now view all property systems (water heater, HVAC, roof, etc.) with real-time age tracking, lifespan progress bars, and alert tier badges (Tier 1 = amber, Tier 2 = red).
- One-tap replacement logging via "Log Replacement" modal. Pre-filled with today's date, supports event types (Full Replacement, Age Adjustment), and optional agent notes. Shows success toast with rescheduled alert count.
- Replacement History timeline modal per system. Displays a vertical timeline of all past replacement events with age transitions, event types, dates, and notes.
- **Undo Reset** support in Replacement History. Each event shows an "Undo Reset" button (disabled if already undone). Undone events are visually dimmed with strikethrough. Calls `POST /systems/{id}/undo-reset`.
- **Set System Age** modal for systems with unknown age. When `age_unknown: true`, the system card shows an "Age Unknown" badge and a "Set Age" prompt. Users can enter either a manufacturing year or a direct age. Calls `PUT /systems/{id}/age`.
- **Add Manual System** modal for adding individual systems to a property. Supports all system types (HVAC, water heater, roof shingle/tile/metal, pool equipment, electrical, plumbing, appliances) with optional name, brand, and age info. Calls `POST /systems/add-manual`.
- **Add Default Systems** wizard for bulk-adding Water Heater + HVAC units + Roof. Configurable per-section age inputs (MFG year or direct age), dynamic HVAC unit list (add/remove), and roof type dropdown (Shingle/Tile/Metal). Calls `POST /systems/add-defaults`.
- **Age Adjustment** mode in the reset modal now supports `adjusted_age`. When "Age Adjustment" is selected, users enter a specific age value (e.g., 3.5 years). When "Full Replacement" is selected, age resets to 0 (brand new).
- New Systems API methods: `GET /systems`, `PUT /systems/{id}/age`, `POST /systems/{id}/reset`, `POST /systems/{id}/undo-reset`, `POST /systems/add-manual`, `POST /systems/add-defaults`, `GET /systems/{id}/history`.
- Updated `SystemResponse` type with new fields: `mfg_year`, `age_unknown`, and nullable `age_at_inspection`, `current_age`, `percentage_used`.
- Updated `ReplacementEventResponse` type with `undone_at` field for tracking undone events.

### Changed
- **Dashboard UI refinements** across all list sections for visual consistency:
  - Section headers now use `pb-3 md:pb-4 mb-0 border-b border-gray-100` with reduced height.
  - Row padding standardized to `py-[10px]` with 52x52px property images and `border-b` dividers.
  - Max 5 rows for dashboard list sections (Requiring Action, Equity Opportunities); max 3 rows for Recent Alerts.
  - Removed row navigation links and chevron arrows from list items (except "View All" header links).
  - Added dismiss button (X) to Properties Requiring Attention rows, wired to `POST /api/property/systems/{systemId}/dismiss`.
  - Renamed "Top Equity Opportunities" → "Top Appreciating Properties" in both section header and stat card title.
  - Stat cards redesigned: larger icon circles, colored values, stacked title/value/subtitle layout, progress bar for Active Properties.
  - Compact empty state for Requiring Action: smaller icon, shorter subtitle text.
- **Recent Property Alerts section** fully integrated with `GET /api/property/scheduled-alerts`:
  - Maps API fields: `property_address`, `client_name`, `alert_type`, `trigger`, `priority`, `scheduled_for`, `status`.
  - Priority mapping: `1=High`, `2=Medium`, `3=Low` with colored badges.
  - Status `scheduled_twilio` displayed as "Sent".
  - Added feedback buttons (Yes/No) per alert with local state tracking.
- **Top Appreciating Properties section** now fetches real data via `propertyAPI.getOpportunities()`:
  - Displays `formatted_gain` from API instead of calculated dummy values.
  - Shows `location` and `last_sale_date` from API response.
- **Breaking: `UploadAndExtractResponse` type** now reflects the async 202 response shape (`upload_id`, `message`, `filename`, `doc_type`) instead of the old synchronous response (`property_id`, `extracted`, `document`).
- `BulkUploadResponse` type: added optional `failed_s3_upload: BulkUploadFailedItem[]` field.
- PDF review step now uses `draftProperty` (fetched from `/my-properties/{id}`), `uploadFilename`, and `pdfDocType` state instead of the old `extractedData` object.
- Second document upload logic in PDF confirm uses `pdfDocType` state instead of `extractedData.document.doc_type`.
- Signup flow now requires phone OTP verification before account creation. Email OTP is optional and the UI silently hides the email verification section when the channel is unavailable.
- `SignUpRequest` interface: `email_otp` is now optional (`email_otp?: string`), `phone_otp` remains required.
- `UserResponse` interface: added `email_verified` and `phone_verified` optional boolean fields.
- Removed Negotiated Wins editing from the property edit modal in Manage Properties. Negotiated Wins can now only be set during property creation.

### Removed
- **Breaking: 8 property fields removed** from the Property schema and all API endpoints to align with the updated backend contract.
  - Removed fields: `year_built`, `square_footage`, `bedrooms`, `bathrooms`, `lot_size`, `property_type`, `purchase_price`, `purchase_date`.
  - `CreatePropertyRequest`: removed all 8 fields and `inspection_date`.
  - `PropertyResponse`: removed all 8 fields.
  - `ConfirmPropertyRequest`: removed all 8 fields; remaining fields made optional.
  - Removed the "Property Specifications" accordion section from the Add Properties form (PDF review and manual entry).
  - Removed the "Property Specifications" display section from the Manage Properties detail panel.
  - Dashboard stats: upcoming closings metric (based on `purchase_date`) replaced with `0`.
  - Dashboard valuation: `closingDate` set to `undefined`.
  - Backend will return `422 Unprocessable Entity` if any removed field is sent after deployment.

### Fixed
- Skip subscription limit check when confirming an existing draft property. Previously, clicking a draft property to confirm it would incorrectly trigger the "Limit Reached" paywall, even though the user was not adding a new property but completing an existing draft.

## [Unreleased] — Manage Properties UI/UX Refactor

### Added
- **Manage Properties detail panel close control**: back-arrow close button positioned to the left of the client avatar; clicking it clears the selected property and returns to the full-width list view.
- **Dynamic system status badges and progress-bar colors** in the property detail panel based on `percentage_used`:
  - `< 50%` → "Good" (emerald/green)
  - `50–74%` → "Fair" (amber/yellow)
  - `75–89%` → "Warning" (orange)
  - `>= 90%` → "Critical" (red)
- **Conditional "History" button** next to "Reset System" for each system; shown only when `replacement_history.length > 0` and opens the replacement-history modal.
- **Responsive mobile toolbar** for Manage Properties:
  - Shorter "Search..." placeholder on small screens
  - Icon-only status filter and "Add Property" buttons on mobile
  - Subtitle hidden on mobile to reduce clutter
- **Responsive mobile detail panel**:
  - System rows stack vertically on mobile while remaining horizontal on desktop
  - Property Insights grid switches from 4 columns on desktop to 2 columns on mobile
  - Reduced padding and font sizes for smaller viewports

### Changed
- **Manage Properties page layout**:
  - Default view now shows the property list full-width; detail panel opens only after selecting a property
  - Left property list panel fixed to `w-96` (384px) when the detail panel is open, matching the search-bar width for perfect vertical alignment
  - Detail panel uses `flex-1` to fill the remaining viewport width
- **Property list styling**:
  - List items changed from rounded card style to table-style rows with `border-b border-gray-200` dividers
  - Selected item highlighted with orange left border (`border-l-orange-400`) and light orange background
- **Property detail panel styling**:
  - Client header, property info grid, and systems list combined into a single white card with `rounded-2xl` and `border border-gray-100`
  - Horizontal divider lines separate header, property info, and systems sections
  - Vertical divider lines between the three property-info columns
  - System rows separated by divider lines
  - Action buttons (Edit, Download Report, Delete) moved directly below the client header card
- **Current Home Value card** in the detail header:
  - Wrapped in a bordered container with left-aligned text
  - Added a purple trending-up icon in the top-right corner
  - Vertically centered with the client name/address block
- **Property Insights section**:
  - Wrapped in a white card with border outline
  - Inner stat cards now use solid tinted backgrounds (purple/orange/amber/blue) with matching border colors
- **Top navigation header** (`common/header/index.tsx`):
  - Hidden on mobile (`hidden lg:flex`) so the Manage Properties mobile toolbar is the only header content visible on small screens
- **Left sidebar** (`common/sidebar/index.tsx`):
  - Dark theme with viano logo, navigation items, plan upgrade cards, and user profile card
  - Active "Manage Properties" item uses orange text

### Fixed
- Pagination footer in the property list now stays at the bottom of the list container regardless of record count by using a flex column layout with `flex-1` on the scrollable list area.
- Desktop system-row action buttons now remain on the right side of the progress bar instead of wrapping to the left.
