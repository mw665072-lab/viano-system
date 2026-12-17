# Add Property redesign

Step 1 uses responsive method and report-type radiogroups, an upload/file card, keyboard navigation, and a mobile pinned action. Steps 2 and 3 retain their editor content and commands with a shared task shell and progress indicator. The desktop header and sidebar remain shared; this task replaces the phone app bar and hides the bottom navigation.

## File limits and processing

- `lib/onboarding.ts:validatePdf` requires a `.pdf` filename (case insensitive), a nonzero size, and a maximum of `25 * 1024 * 1024` bytes (26,214,400 bytes, displayed as 25 MB to match existing validation).
- No page-count or encryption checks exist in the available frontend validator. The previous 300-page/encryption copy was not evidence of enforcement, so Step 1 no longer asserts those limits. Server validation messages remain visible, including password-protected errors when returned.
- Supporting-document limits and validation in the review editor are unchanged.
- Uploads still use `onboardingAPI.upload` and navigate to the exact returned draft. Extraction continues asynchronously in that draft. The upload endpoint exposes no byte-progress callback, so the upload bar is indeterminate; the existing extraction job progress remains numeric.
- Bulk processing retains sequential uploads, individual report types, selection/removal, quota checks, partial failure handling, and individual draft review links. Manual entry still creates a saved draft through the existing endpoint.

## Special states

- First home: signup routes now include `welcome=1`. The welcome state additionally requires quota `current_count === 0` and no pending drafts. An ordinary zero-property visit does not imply signup. It shows the first-home title/subtext and dashboard skip link, and hides Cancel.
- Plan full: quota `current_count >= max_allowed`. Plan name comes from the shared billing-status response. Existing billing-lock and draft-reservation blockers keep their original actions; payment failures are not presented as an upgrade fix.
- Brokerage allocation full: the same quota condition, with billing `funding_source === 'brokerage'` or `plan === 'brokerage'`. It shows the allocation message without a local Upgrade button.
- Extraction failure: upload rejection retains the file, the backend error, Retry, and Enter manually. Failed background extraction jobs in the review editor also show recovery controls; entering manually keeps the existing draft.
- URL choices: `method=pdf|bulk|manual` and `type=home|4point` are normalized on entry, pushed on selection, and retained when opening a draft. Back restores the previous selection.

## Verification

- `npm test`: 80 passed.
- `npm run typecheck`: passed.
- Signup wrong-code recovery and the updated post-signup redirect: passed.
- `npx playwright test --config playwright.add-property.config.ts`: 19 tests covering the screenshot matrix and interactions (API responses mocked; no live customer changes).
- Targeted ESLint checks pass for the changed onboarding components and new tests. The shared layout still has its pre-existing `react-hooks/set-state-in-effect` error on `setIsCheckingAuth(false)`.

## Screenshots

Screenshots use fixture accounts at the requested widths. Each pair is light / dark.

| View | Light | Dark |
| --- | --- | --- |
| Desktop 1440, default | [Light](../.preview/add-property-1440-default-light.png) | [Dark](../.preview/add-property-1440-default-dark.png) |
| Desktop 1440, file attached | [Light](../.preview/add-property-1440-attached-light.png) | [Dark](../.preview/add-property-1440-attached-dark.png) |
| Desktop 1440, plan full | [Light](../.preview/add-property-1440-full-light.png) | [Dark](../.preview/add-property-1440-full-dark.png) |
| Mobile 390, default | [Light](../.preview/add-property-390-default-light.png) | [Dark](../.preview/add-property-390-default-dark.png) |
| Mobile 390, file attached | [Light](../.preview/add-property-390-attached-light.png) | [Dark](../.preview/add-property-390-attached-dark.png) |
| Mobile 390, first home | [Light](../.preview/add-property-390-first-home-light.png) | [Dark](../.preview/add-property-390-first-home-dark.png) |
