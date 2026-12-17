# Top Appreciating Properties redesign

Rebuilt the page with a semantic sortable desktop table at 768px and up, a compact mobile list below 768px, theme-token colors, summary tiles, ten-row progressive loading, loading skeletons, error Retry, and empty/locked states. Mobile uses a Home back link and centered title with the existing Home tab active. The desktop header/sidebar are retained.

## Data sources and omissions

The existing `useOpportunities` hook reads `GET /api/property/opportunities`:

| Display | Endpoint field |
| --- | --- |
| Estimated gain | `properties[].appreciation_amount`, formatted to one decimal in K/M with a signed prefix |
| Percentage since purchase | `properties[].appreciation_percentage`; omitted when unavailable, never derived from an assumed price |
| Bought date | `properties[].last_sale_date`; invalid/missing dates omitted |
| Property / location / owner | `address` (or `property_name`), `location`, `client_name` |
| Gaining value count / total estimated gain | Count and sum of finite positive `appreciation_amount` values returned by the endpoint |

Zero and nonnumeric gains are excluded. Returned losses appear in muted red when positive gains exist; a response with no positive gains shows the requested empty state. Default sorting is descending gain. Gain and Bought headers toggle direction with `aria-sort`; missing dates sort last. Rank chips preserve their gain rank when the table is sorted by date.

**Last updated is hidden:** neither the response nor its property items declare a valuation update timestamp. No current date or timestamp from a different endpoint is substituted.

**Share update is hidden everywhere on this page and remains absent from both dashboard variants.** The existing outreach prepare endpoint renders a draft for an existing outreach item ID; it does not create an owner value-update draft from a property. There is no supported valuation draft endpoint or existing frontend template. No new message text is manufactured. The tip omits the sentence promising a draft; View property remains available and fills the mobile action row.

**Minimum plan name is unavailable.** The capability provides allowed/reason/billing action, but no minimum plan name; the plan catalog has no per-feature entitlement mapping. The locked copy therefore says ?Top appreciating is available on a paid plan.? Upgrade plan opens the existing upgrade dialog. Summary tiles remain hidden.

## Cached feature access

The page reuses `useFeatureAccess`, `useCapabilities`, and `shouldRequestPaidData` from the app-wide capability store. Cached results display immediately and revalidate in the background. A first visit with unknown access shows two tile skeletons and three row skeletons while data and access requests run concurrently. No ?Checking feature access?? message is rendered. Access errors show Retry inside the list card; a 402/403 locks the page even if cached access was allowed.

The browser test delayed the user/access response across a reload and confirmed that cached allowed access still displayed the data without an access-check message. It also verified the first-visit skeleton and authoritative server denial.

## Validation

- TypeScript passed.
- Targeted ESLint passed for the page, view helper, dashboard card, and browser suite.
- Eight browser tests passed: data/empty/locked in both themes, cached-access refresh and error Retry, first-visit loading and server denial. They also check sorting, Show more, missing percentage, loss/zero handling, and no horizontal overflow at 360px and 768px.
- Three unit tests passed for signed K/M formatting, missing values, UTC purchase dates, and sorting with unknown dates.
- All eight screenshots below were visually inspected. They use explicit test API fixtures, not production claims.

## Screenshots

| View | Light | Dark |
| --- | --- | --- |
| Desktop data | [Light](../test-results-local/appreciation/appreciation-light-data-screenshots/desktop-1440-data-light.png) | [Dark](../test-results-local/appreciation/appreciation-dark-data-screenshots/desktop-1440-data-dark.png) |
| Desktop empty | [Light](../test-results-local/appreciation/appreciation-light-empty-screenshots/desktop-1440-empty-light.png) | [Dark](../test-results-local/appreciation/appreciation-dark-empty-screenshots/desktop-1440-empty-dark.png) |
| Desktop locked | [Light](../test-results-local/appreciation/appreciation-light-locked-screenshots/desktop-1440-locked-light.png) | [Dark](../test-results-local/appreciation/appreciation-dark-locked-screenshots/desktop-1440-locked-dark.png) |
| Mobile data | [Light](../test-results-local/appreciation/appreciation-light-data-screenshots/mobile-390-data-light.png) | [Dark](../test-results-local/appreciation/appreciation-dark-data-screenshots/mobile-390-data-dark.png) |
