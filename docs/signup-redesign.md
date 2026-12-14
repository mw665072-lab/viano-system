# Agent signup redesign

## Configuration confirmed before implementation

- The owner confirmed all SMS destination countries are enabled. `SUPPORTED_COUNTRIES` is a fixed list of the geographic calling regions supported by `libphonenumber-js/min`. Names are shared verbatim between server and browser to prevent locale-dependent hydration mismatches.
- The owner confirmed email/password authentication without a required username. The backend now accepts an omitted username and leaves it out of Clerk user creation; older clients may still supply one.
- The owner confirmed passwords require at least eight characters, one number, one uppercase letter, and one special character. These rules are enforced in both the form and backend. Clerk password checks remain enabled; breached-password rejection is mapped to a safe error.
- SMS verification is implemented by the existing Twilio Verify integration, not Clerk's frontend signup API. Standard agent signup collects email without requiring an email code. Database phone-verification state and profile creation are preserved.
- The free tier is two properties, confirmed by `FREE_PROPERTY_LIMIT = 2` in backend `src/stripe/service.py`.
- Existing routes were `/signup`, `/login`, and `/manage-properties/add-properties`. Standard `/signup` now redirects to `/sign-up`; verification uses `/sign-up/verify`.
- Brokerage invitations require a verified email in the existing backend. Their existing `/signup?next=/broker/invitation` flow is retained to preserve invitation acceptance. Company signup remains `/broker/signup`.

These dashboard settings were supplied by the owner, not independently retrieved from live provider dashboards.

## Flow and provider methods

1. `/sign-up` validates names, work email, the selected country's phone number, password requirements, and the required agreement checkbox. Phone numbers are formatted with `AsYouType` and validated/normalized with `parsePhoneNumberFromString` from `libphonenumber-js/min`.
2. `POST /api/auth/otp/preregister/send` calls Twilio `verify.v2.services(...).verifications.create(channel="sms")`.
3. `/sign-up/verify` presents six accessible code inputs, keyboard movement, paste/autofill handling, automatic submission, and a 45-second resend countdown. Direct access without an in-memory signup returns to `/sign-up`.
4. `POST /api/auth/signup` checks the code using Twilio `verification_checks.create`, creates the Clerk user with `client.users.create`, and creates the existing RDS profile through `auth_service.create_user`. It does not grant SMS marketing/alert consent. Invalid, expired, and rate-limited verification errors are distinguished; safe structured errors also include messages for older clients.
5. The frontend calls the existing login endpoint, which verifies the Clerk password and issues the app's JWT session. Successful login uses session storage and opens `/manage-properties/add-properties`. If automatic login fails after successful creation, the user is sent to `/login` with the account-created notice and the first-home return path, avoiding duplicate signup attempts.

Details and passwords live only in the React provider while moving between steps. Reloading clears them; changing the phone number preserves the other fields while navigating back. Passwords and verification codes are never written to browser storage.

## Remaining configuration

Published Terms and Privacy Policy URLs were not present in the repository and have been requested from the owner. Set `NEXT_PUBLIC_TERMS_URL` and `NEXT_PUBLIC_PRIVACY_URL` to the real published pages. Until configured, the policy controls explain that the documents are unavailable; no policy text or destination has been invented. The agreement checkbox is required, but the published-policy links are still a release dependency.

Restart/deploy the backend together with the frontend: the new form omits `username`, which the old backend required.

## Validation

Results: 10 redesigned-signup browser tests, 7 existing-invitation browser tests, and 26 backend tests passed. TypeScript and targeted ESLint checks passed. Desktop, mobile, tablet, and dark-mode screenshots were inspected.

- Frontend: `npm run typecheck` and targeted ESLint checks.
- Browser: `npx playwright test --config .signup.playwright.ts` against the development server at `http://localhost:3000`.
- Existing invitation regression coverage: `npx playwright test --config .agent-auth.playwright.ts --grep "invited|invitation signup"`.
- Backend: `python -B -m pytest tests/test_agent_signup_redesign.py tests/test_brokerage_signup.py -q -p no:cacheprovider`.
- Browser API responses and backend provider calls are mocked for validation. No real SMS messages or live accounts were created by these tests.

## Screenshots

| State | Desktop 1440px | Mobile 390px |
| --- | --- | --- |
| Details, empty | [Desktop](../test-results/signup-redesign/signup-redesign-signup-scr-6f2e6-wrong-code-recovery-at-1440/step-1-1440-empty.png) | [Mobile](../test-results/signup-redesign/signup-redesign-signup-scr-5fdad--wrong-code-recovery-at-390/step-1-390-empty.png) |
| Details, validation errors | [Desktop](../test-results/signup-redesign/signup-redesign-signup-scr-6f2e6-wrong-code-recovery-at-1440/step-1-1440-validation.png) | [Mobile](../test-results/signup-redesign/signup-redesign-signup-scr-5fdad--wrong-code-recovery-at-390/step-1-390-validation.png) |
| Verification, partial code | [Desktop](../test-results/signup-redesign/signup-redesign-signup-scr-6f2e6-wrong-code-recovery-at-1440/step-2-1440-partial.png) | [Mobile](../test-results/signup-redesign/signup-redesign-signup-scr-5fdad--wrong-code-recovery-at-390/step-2-390-partial.png) |
| Verification, incorrect code | [Desktop](../test-results/signup-redesign/signup-redesign-signup-scr-6f2e6-wrong-code-recovery-at-1440/step-2-1440-wrong-code.png) | [Mobile](../test-results/signup-redesign/signup-redesign-signup-scr-5fdad--wrong-code-recovery-at-390/step-2-390-wrong-code.png) |

Screenshots are local test artifacts, regenerated by the browser suite, and are not committed.

## References

- [Clerk backend error codes](https://clerk.com/docs/guides/development/errors/backend-api): `form_identifier_exists` and `form_password_pwned`.
- [libphonenumber-js documentation](https://www.npmjs.com/package/libphonenumber-js): number formatting and validation.
