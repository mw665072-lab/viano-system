# Profile redesign

`/profile` now uses the dashboard shell, responsive cards at the 768px breakpoint, and theme tokens throughout the page. Desktop has wrapping 3:2 columns; mobile separates identity and contact details, keeps the Profile tab active, and provides the additional navigation rows. Existing edit, OTP, phone-change consent re-affirmation, upgrade, billing portal, and logout actions are retained.

## Data sources

| Card | Source |
| --- | --- |
| Billing pause banner | `useBillingStatus()` → `GET /api/billing/status`; `messagesPausedNotice()` reads `paused_count`, falling back to `suspended_message_count`. Zero hides the banner. Existing subscription recovery routes to plans; other billing fixes open the customer portal. The alert remains mounted across ordinary renders. |
| Identity / contact | `fetchCurrentUser(true)` → `GET /api/auth/user/me`: first/last name, role, email, mobile number, `email_verified`, `phone_verified`. `libphonenumber-js` formats +1 numbers nationally and other countries internationally. |
| Text alerts | `SmsConsentProvider`, initialized from `user/me.sms_consent`; updates use `POST /api/auth/user/me/sms-consent`. |
| Recent activity | `fetchUserProcesses()` → `GET /api/process/my-processes`, joined to `fetchUserProperties()` → `GET /api/property/my-properties` for client names. Process records sort by start time, newest first; the card shows three and View all opens the history dialog. Events are labeled Property processing because that is the available event source. |
| Plan / usage | Billing response `plan_name`, `monthly_cost`, `property_limit`, `status`/subscription status; `usedProperties()` reads `active_properties` with the existing `total_properties` fallback. Top-plan detection uses the shared `TOP_PLAN` configuration. |
| Brokerage funding | Billing `funding_source`, `brokerage_name`, and `property_limit`; a remaining personal subscription uses `has_subscription` plus `subscription.plan_name` and `subscription.monthly_cost`. |
| Processing counts | Property list joined to its latest process record. Completed and pending are counted separately; active processing statuses share the Processing tile. |
| Account / mobile links | Notification settings focuses Text alerts. Change password opens the existing `/forgot-password` recovery flow. Logout uses `clearAuth()` without adding confirmation. Shield and the locked Contractors upgrade entry preserve the existing sidebar/mobile availability rules. |

Identity, activity/processing, and billing load independently with local skeletons, errors, and Retry. Feature-access checks do not gate the page.

## Shared text-alert state

The sidebar and Profile switch both consume the same existing `SmsConsentProvider`. It performs an optimistic update, saves the existing consent payload, replaces state with the server response, and rolls back on failure. Profile displays the failure as an accessible toast. The existing consent disclosure payload and backend timestamp/number recording are unchanged, including consent re-affirmation after a verified phone change. The Profile switch is disabled until the phone is verified.

## Missing sources and existing-product limitations

- Profile-photo URL and broker contact name are absent from the current API types. The page uses initials and omits the broker name.
- There is no broader client-activity feed; recent activity shows actual property-processing events, not invented communications.
- Manage Properties has no exact Completed / Pending / Processing filters. Processing tiles remain informational; its existing Pending setup filter includes several statuses and would not match these counts.
- There is no dedicated notification-settings page or authenticated change-password endpoint. The rows use the available text-alert settings and password recovery flow.
- Contractors has no implemented destination or feature-access capability in this app. Its existing locked upgrade prompt is retained; Shield remains available as in the sidebar. No new feature entitlements are inferred.
- Missing contact values, role, and dates are omitted; personal-plan price/name details appear only when provided.

## Screenshots

These use deterministic test fixtures, not production customer data. Desktop viewport is 1440 × 1100; mobile is 390 × 844.

| Scenario | Light | Dark |
| --- | --- | --- |
| Agent, billing banner | [Desktop](../.preview/profile-desktop-agent-light.png) | [Desktop](../.preview/profile-desktop-agent-dark.png) |
| Brokerage member, no banner | [Desktop](../.preview/profile-desktop-brokerage-light.png) | [Desktop](../.preview/profile-desktop-brokerage-dark.png) |
| Mobile top | [Mobile](../.preview/profile-mobile-top-light.png) | [Mobile](../.preview/profile-mobile-top-dark.png) |
| Mobile bottom | [Mobile](../.preview/profile-mobile-bottom-light.png) | [Mobile](../.preview/profile-mobile-bottom-dark.png) |

## Validation

- `npm run typecheck`
- `npx eslint app/profile/page.tsx components/profile/overview.tsx common/header/index.tsx tests/browser/profile.spec.ts playwright.profile.config.ts`
- `npx playwright test --config playwright.profile.config.ts` (uses an existing development server at `127.0.0.1:3000`). Tests cover the screenshot matrix, mobile overflow, 768px breakpoint, active header link, consent synchronization and rollback, billing isolation/retry, edit and email verification entry points, activity-dialog Escape handling, and an unverified international phone.

The shared layout has an existing `react-hooks/set-state-in-effect` lint failure at its authentication check; this change only adds `/profile` to its self-padded route list.
