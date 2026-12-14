# Plans & billing redesign

## Step 0: verified plan data and billing behavior

The configured backend's public `GET /api/billing/plans` endpoint was read directly during implementation. It returned:

| API slug | API name | Monthly price | Property limit | Verified additional plan features |
| --- | --- | --- | --- | --- |
| core | Core Plan | $49 | 15 | None supplied |
| pro | Pro Plan | $99 | 50 | None supplied |
| elite | Elite Plan | $149 | 100 | None supplied |

The design's prices and limits match this response. Names, prices and limits are fetched at runtime; these numbers are not embedded in the page. The endpoint returns major-unit `monthly_price` values, not cents, and does not include currency. The existing integration uses USD for catalog prices; the new formatter retains that convention. Proration previews supply their own currency and cent amounts, which are formatted using that currency.

- **Features:** `PlanInfo` contains no feature-entitlement matrix. The old modal's local Pro metadata declared ?Priority support,? but no implementation or entitlement was found beyond that marketing string. It was removed from the shared presentation config and the legacy modal. ?Advanced reporting? has no implementation and is not displayed. No placeholders remain. Cards show the actual property limit; comparison rows show monthly price and properties.
- **Recommended:** the existing local config explicitly marked Pro as popular. That setting is retained in the shared presentation config. If no listed plan has that marker, the next higher priced plan is selected; no recommendation is fabricated above the top plan.
- **Free tier:** supported by `BillingStatusResponse.plan = 'free'`, `property_limit`, and `free_property_limit`. The prior backend audit in `docs/signup-redesign.md` records `FREE_PROPERTY_LIMIT = 2`. This page reads the account's returned limit, displaying ?Free ? 2 properties? when the API returns two; it does not hard-code the free limit.
- **Custom:** existing modal copy targets large teams and brokerages beyond the top individual plan's property limit. That wording is retained; the threshold comes from the returned top plan. Contact uses the existing `mailto:sales@viano.io?subject=Custom%20plan%20inquiry` link.
- **New subscribers:** `POST /api/billing/create-checkout-session` with the selected plan, then redirect to the returned checkout URL. No extra confirm dialog.
- **Existing subscribers:** `POST /api/billing/preview-plan-change`, then an explicit confirmation calling `POST /api/billing/change-plan` with the exact preview `proration_date`. Preview line items, due-today/credit amounts, currency and next-renewal fields come from the API.
- **Billing management:** `GET /api/billing/portal`, then redirect to its URL for payment methods, invoices and cancellation. No endpoints or billing rules were changed.

## Implementation

Added the previously missing `/billing` page. Desktop uses a wrapping current-plan card, live plan grid, Custom card, and semantic comparison table. Mobile uses Profile navigation, the active Profile tab, recommended-first stacked cards, and no comparison table. Theme tokens cover all new colors.

Current usage uses `usedProperties()` (`active_properties`, falling back to `total_properties`). The bar changes at 90% and 100%. Higher-plan price differences use returned prices. Over-limit switches are disabled with a visible count/limit explanation, while server validation still remains authoritative.

Brokerage-funded agents see their company and allocation instead of personal plan cards and comparison. If they also hold a personal subscription, the page shows the review note and customer-portal action. Broker admins retain their existing `/broker/plans` route from upgrade controls.

The billing banner is shared with Profile. It uses the existing paused-message helper and past-due status. If an account is past due but no positive paused count is supplied, it says the account is past due without inventing a message count. For an ended subscription requiring resubscription, it preserves the existing ?Choose a plan? recovery path rather than sending the user to a payment-method-only action.

The new page is linked from Profile's ?Plans & billing? control and normal upgrade actions. The sidebar marks its upgrade control active on `/billing`, including when an Elite user reaches it through Profile.

The native modal dialog includes an explicit Tab/Shift+Tab focus loop, Escape dismissal, focus restoration, preview loading, and in-dialog errors. Canceling a pending preview ignores its eventual response. Confirmation is required before any plan-change POST. A successful switch announces ?You're on {Plan},? refreshes the shared billing/usage caches, and emits the existing `viano:billing-changed` event for capabilities, sidebar and Profile consumers. A failed change can be retried; failures remain visible even if the dialog was closed while confirmation was in flight.

## Design copy changed or omitted

- Kept API names ?Core Plan,? ?Pro Plan,? and ?Elite Plan.?
- Removed unsupported ?Priority support,? ?Advanced reporting,? and placeholder feature claims.
- Trial status uses a blue ?Trial? chip: the response has no `trial_end`; `current_period_end` is not substituted. Canceling status uses the real period-end date when supplied, otherwise ?Canceling.?
- ?Ask your broker? omits a contact name: billing/membership responses provide the company name but no broker contact name.
- No invented proration timing sentence. The dialog shows the actual preview lines and due-today/credit/next-renewal values instead.
- Missing paused-message count is not replaced with an assumed number. Ended subscriptions retain their resubscribe recovery action.
- Comparison contains only price and property capacity because no verified extra plan features are available.

## Validation

- TypeScript and targeted ESLint checks passed.
- Nine billing browser scenarios passed: active/past-due/brokerage layouts in both themes; preview/focus trap/Escape/failure/retry/success and portal; free checkout and catalog Retry; blocked downgrade. Checked no horizontal overflow at 360px and 768px.
- Ten existing Profile browser scenarios passed after sharing the billing banner.
- Three unit tests passed for currency handling, status/date behavior and recommendation logic.
- Payment-flow tests used intercepted fixture endpoints. No real checkout, portal session, subscription change or charge was made. Only the public plan catalog was read from the configured backend.
- All ten screenshots below were visually inspected. Account data is explicit test fixture data; the catalog fixtures match the observed public endpoint.

## Screenshots

| View | Light | Dark |
| --- | --- | --- |
| Desktop 1440 active Core | [Light](../test-results-local/billing/billing-redesign-light-active-screenshots/desktop-1440-active-light.png) | [Dark](../test-results-local/billing/billing-redesign-dark-active-screenshots/desktop-1440-active-dark.png) |
| Desktop 1440 past due | [Light](../test-results-local/billing/billing-redesign-light-past-due-screenshots/desktop-1440-past-due-light.png) | [Dark](../test-results-local/billing/billing-redesign-dark-past-due-screenshots/desktop-1440-past-due-dark.png) |
| Desktop 1440 brokerage | [Light](../test-results-local/billing/billing-redesign-light-brokerage-screenshots/desktop-1440-brokerage-light.png) | [Dark](../test-results-local/billing/billing-redesign-dark-brokerage-screenshots/desktop-1440-brokerage-dark.png) |
| Mobile 390 top | [Light](../test-results-local/billing/billing-redesign-light-active-screenshots/mobile-390-top-light.png) | [Dark](../test-results-local/billing/billing-redesign-dark-active-screenshots/mobile-390-top-dark.png) |
| Mobile 390 bottom | [Light](../test-results-local/billing/billing-redesign-light-active-screenshots/mobile-390-bottom-light.png) | [Dark](../test-results-local/billing/billing-redesign-dark-active-screenshots/mobile-390-bottom-dark.png) |
