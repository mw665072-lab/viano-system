# Monthly Message Queue: Frontend Integration Plan

**Audience:** the agent or developer building the frontend for the monthly message queue in this repo
(`Viano-Frontend-App`). Read the whole document before writing code.

**Backend:** finished in `NaqibAhmad/VianoSystems`, PRs **#66 → #71**, all targeting `dev`. This document
lists every endpoint and field you need, so you shouldn't need to read the backend code.

---

## 0. What you are building

Today each Realtor gets up to three SMS texts per touchpoint, for every property. The monthly queue
replaces those with **one text a month**:

> Viano: You have 4 December updates across 2 properties. Open your messages: https://viano.io/messages?month=2026-12 Reply STOP to opt out.

The link opens a new **Messages** area in this app, usually on a phone. On it the Realtor can:

1. See the month's updates, grouped by property: "4 updates across 2 properties".
2. Open a property and see its updates in date order.
3. Open an update (the **card**) and read why it's due, plus a ready-to-send message for the homeowner.
   They **copy** the message and send it from their own phone or email. Viano never texts homeowners.
4. Tap **Mark contacted** with the actual date they reached the homeowner. The update leaves the
   pending list and appears under **Recently contacted**.
5. Ask for **contractor recommendations** for the update's trade (HVAC, roofing and so on) and copy
   them, if the homeowner asks. This also works later, from Recently contacted.

Updates still pending from earlier months show in the current month as **Overdue**. Updates added after
the month's text was sent are marked **New**.

---

## 1. Ground rules

1. **Follow existing patterns.**
   - Client components (`"use client"`) that fetch in `useEffect`.
   - `Skeleton` while loading, a red error box with **Retry**, and an empty state.
   - A desktop table plus mobile cards.
   - Manrope (`style={{ fontFamily: "Manrope, sans-serif" }}`), `#0C1D38` text, orange accents, and
     full `dark:` variants.

   Good references:
   - `app/upcoming-touchpoints/page.tsx` for list pages;
   - `components/touchpoints/alert-detail-modal.tsx` for the bottom-sheet modal, the "Copied"
     state, and the guard against late responses;
   - `app/billing/success/page.tsx` for `useSearchParams` inside `Suspense`.
2. **No new dependencies.** Everything here can be built with what's installed.
3. **Don't modify** `/upcoming-touchpoints`, `/recent-alerts` or `AlertDetailModal`. Other pages still
   use them. Build the Messages card as a **new** component on the new endpoints. The old
   `GET /api/property/touchpoints/{id}` calls Google Places, a paid service, on every open, so the new
   card must not use it.
4. **Cost rules:**
   - Loading the month, property or recently contacted lists must never call a paid service. The new
     list endpoints are pure database reads.
   - The card may call `prepare` once, when its draft isn't ready (see §4.2).
   - **Recommendations are fetched only when the Realtor taps the button.** Every fetch is a paid
     Google Places call. Never prefetch, poll or auto-refresh them, and **never persist them**
     (no `localStorage` or `sessionStorage`), because Google's terms forbid storing place details.
5. **Mobile first.** Most users arrive from the SMS link on a phone:
   - test at 375 px wide;
   - tap targets at least 40 px;
   - the card is a bottom sheet on mobile, like the existing modal.
6. **Git:**
   - Branch from `dev`, named `feat/monthly-message-queue`. If `feat/property-quota-hardening` hasn't
     merged into `dev` yet, branch from it instead.
   - Open the PR into `dev`.
   - Add a `CHANGELOG.md` entry in the existing Keep a Changelog style, titled
     "pairs with backend PRs #66–#71".
   - **Don't add AI attribution lines** ("Generated with …" or "Co-Authored-By: …") to commits or the
     PR.

---

## 2. Running against the backend locally

The endpoints only exist on the backend branches until #66–#71 merge into `dev`.

> **Two safety checks before running the backend locally:**
> 1. **Which database.** The backend's `.env` can point at the real production database (`viano-db`).
>    Before running anything, check:
>    `.venv\Scripts\python -c "from src.config import settings; from urllib.parse import urlsplit; print(urlsplit(settings.DATABASE_URL).hostname)"`
>    It must print `localhost`. If it doesn't, stop and ask the backend owner.
> 2. **Real texts.** Starting the API also starts its scheduled jobs: the daily texts at 00:30 Eastern
>    and the monthly text at 10:00 Eastern on weekdays. They use the real Twilio credentials. Make sure
>    no Realtor in the local database has SMS consent turned on, except your own test account with
>    your own phone number.

1. Backend repo: `E:\VianoSystems`.
   - Use branch `feat/messages-queue-q6`, which contains all six steps, or `dev` once they're merged.
   - Its local database needs migrations up to `1b2c3d4e5f6a`: run
     `.venv\Scripts\python -m alembic upgrade head` against the **local** database only.
2. Start the API: `.venv\Scripts\python -m uvicorn main:app --port 8000`
3. In this repo's `.env.local`, set `NEXT_PUBLIC_API_URL=http://localhost:8000`, then `npm run dev`.
   The backend already allows CORS from `http://localhost:3000`.
4. Log in with a test Realtor account that has at least one live property. "Overdue" and "New" only
   appear after a monthly text has been sent for that account. Ask the backend owner to simulate one;
   the backend has a fake-sender path for this.

---

## 3. API contract

All endpoints need the logged-in user's JWT. `apiRequest` in `lib/api.ts` already sends it and refreshes
it. The Realtor always comes from the token; URLs only carry a month or an ID.

**Common errors:**

| Status | Meaning | `ApiError.detail` |
|---|---|---|
| 404 | The property or update isn't yours, or the property was transferred | string |
| 409 | Action not possible in the current state | `{ code, message }` (codes below) |
| 422 | Invalid input: a bad `month`, or a future contact date | a string for a bad month; `{ code: "future_date", message }` for the date |

`extractApiErrorMessage` already turns `{ code, message }` into a readable `ApiError.message`. Branch
your logic on `code`, not on the message text.

### 3.1 Endpoints

| Method and path | Purpose |
|---|---|
| `GET /api/outreach?month=YYYY-MM` | Month summary. **Omit `month`** to get the current month in America/New_York; the response's `month` tells you which month it was. |
| `GET /api/outreach/properties/{propertyId}?month=YYYY-MM` | One property's updates for the month, in date order. A property with no updates returns `items: []`, not 404. |
| `GET /api/outreach/items/{itemId}` | The card. A **pure database read**, never paid. Works in any month, before or after contact. |
| `POST /api/outreach/items/{itemId}/prepare` | Renders and saves the homeowner draft **only if** it's missing or out of date, then returns the card. Idempotent. **409** `withdrawn`. |
| `POST /api/outreach/items/{itemId}/copy` | Returns the saved draft text for copying. Records nothing: copying isn't contact. **409** `withdrawn`, `draft_not_ready` or `draft_stale`. |
| `POST /api/outreach/items/{itemId}/complete` | **Mark contacted.** Body `{ "contacted_on": "YYYY-MM-DD" }`, optional, defaulting to today in Eastern time. Idempotent. **409** `already_contacted` (a different date was already recorded) or `withdrawn`; **422** `future_date`. |
| `GET /api/outreach/items/{itemId}/recommendations` | Contractors plus copyable text. **A paid call on every request**, so call it on tap only. **409** `withdrawn`. |
| `GET /api/outreach/contacted?limit=50` | Recently contacted, newest first, across months. `limit` is 1–200. |
| `GET /api/property/touchpoints/{itemId}/anniversary-card` | Existing endpoint, already in `propertyAPI.getAnniversaryCard`. `itemId` is the same message ID. Use it when `anniversary_year != null`. |

### 3.2 Types (paste into `lib/api.ts`, next to the other interfaces)

```ts
/** check_in | system_alert | anniversary | insurance | home_value | maintenance | negotiated_win | intro | other */
export type OutreachKind =
    | 'check_in' | 'system_alert' | 'anniversary' | 'insurance' | 'home_value'
    | 'maintenance' | 'negotiated_win' | 'intro' | 'other';

/** Dates are "YYYY-MM-DD" (date only). Timestamps are ISO-8601 with a timezone. */
export interface OutreachPropertyRow {
    property_id: string;
    address: string;
    homeowner: string;
    /** Includes overdue carry-over. */
    pending_count: number;
    overdue_count: number;
    new_count: number;
    next_outreach_on: string;
}

export interface OutreachMonthResponse {
    month: string;                  // "YYYY-MM"
    pending_update_count: number;   // includes overdue carry-over
    overdue_update_count: number;   // carried over from earlier months (current month only)
    new_update_count: number;       // added after this month's text was sent
    property_count: number;
    properties: OutreachPropertyRow[];
}

export interface OutreachListItem {
    item_id: string;
    outreach_on: string;
    kind: OutreachKind;
    title: string;
    trigger: string | null;
    priority: number | null;
    homeowner: string;
    /** Why it's due (Realtor-facing context). */
    reason: string | null;
    overdue: boolean;
    new: boolean;
}

export interface OutreachPropertyMonthResponse {
    month: string;
    property_id: string;
    address: string;
    homeowner: string;
    pending_count: number;
    overdue_count: number;
    new_count: number;
    items: OutreachListItem[];
}

export type OutreachDraftStatus = 'ready' | 'not_prepared' | 'stale';

export interface OutreachCard {
    item_id: string;
    property_id: string;
    address: string;
    homeowner: string;
    month: string | null;
    outreach_on: string | null;
    kind: OutreachKind;
    title: string;
    trigger: string | null;
    priority: number | null;
    reason: string | null;
    /** Ended by a property transfer, replaced by a system reset, or on billing hold. */
    withdrawn: boolean;
    /** `text` is only present when status is 'ready'. */
    draft: { status: OutreachDraftStatus; text: string | null; rendered_at: string | null };
    /** Whether contractor recommendations apply (fetch them with getRecommendations). */
    recommendations_available: boolean;
    anniversary_year: number | null;
    /** Set once marked contacted. */
    contact: { contacted_on: string; recorded_at: string } | null;
}

export interface OutreachCopyResponse { item_id: string; text: string; draft_rendered_at: string; }

export interface OutreachCompleteResponse {
    item_id: string;
    contact_event_id: string;
    contacted_on: string;
    recorded_at: string;
    /** True when this repeated an earlier "Mark contacted" with the same date. */
    already_recorded: boolean;
}

export interface OutreachRecommendations {
    item_id: string;
    available: boolean;                 // false: no relevant trade (e.g. a check-in)
    trade: string | null;               // e.g. "HVAC contractor"
    contractors: ContractorReferral[];  // same shape as the existing ContractorReferral
    copy_text: string | null;           // ready-to-copy list; null when there are no results
}

export interface OutreachContactedItem {
    /** null when a later schedule change removed the update: show it, but don't make it clickable. */
    item_id: string | null;
    property_id: string;
    address: string;
    homeowner: string;
    title: string;
    kind: OutreachKind;
    outreach_on: string | null;
    month: string | null;
    contacted_on: string;
    recorded_at: string;
}

export interface OutreachContactedResponse { count: number; items: OutreachContactedItem[]; }

/** Codes carried in ApiError.detail.code for 409/422 responses from the outreach endpoints. */
export type OutreachErrorCode =
    | 'withdrawn' | 'draft_not_ready' | 'draft_stale' | 'already_contacted' | 'future_date';
```

### 3.3 API group (add to `lib/api.ts`, alongside `propertyAPI`)

```ts
export const outreachAPI = {
    /** Month summary. Omit `month` for the current month (America/New_York). */
    getMonth: (month?: string) =>
        apiRequest<OutreachMonthResponse>(`/api/outreach${month ? `?month=${encodeURIComponent(month)}` : ''}`),
    getPropertyMonth: (propertyId: string, month?: string) =>
        apiRequest<OutreachPropertyMonthResponse>(
            `/api/outreach/properties/${encodeURIComponent(propertyId)}${month ? `?month=${encodeURIComponent(month)}` : ''}`),
    getCard: (itemId: string) =>
        apiRequest<OutreachCard>(`/api/outreach/items/${encodeURIComponent(itemId)}`),
    prepare: (itemId: string) =>
        apiRequest<OutreachCard>(`/api/outreach/items/${encodeURIComponent(itemId)}/prepare`, { method: 'POST' }),
    copy: (itemId: string) =>
        apiRequest<OutreachCopyResponse>(`/api/outreach/items/${encodeURIComponent(itemId)}/copy`, { method: 'POST' }),
    complete: (itemId: string, contactedOn?: string) =>
        apiRequest<OutreachCompleteResponse>(`/api/outreach/items/${encodeURIComponent(itemId)}/complete`, {
            method: 'POST',
            body: JSON.stringify(contactedOn ? { contacted_on: contactedOn } : {}),
        }),
    /** Paid Google Places call on every request: call on an explicit tap only, never prefetch or store. */
    getRecommendations: (itemId: string) =>
        apiRequest<OutreachRecommendations>(`/api/outreach/items/${encodeURIComponent(itemId)}/recommendations`),
    getContacted: (limit = 50) =>
        apiRequest<OutreachContactedResponse>(`/api/outreach/contacted?limit=${limit}`),
};

/** The `code` from an outreach 409/422 error, if any. */
export function getOutreachErrorCode(err: unknown): OutreachErrorCode | undefined {
    if (err instanceof ApiError && err.detail && typeof err.detail === 'object') {
        const code = (err.detail as Record<string, unknown>).code;
        if (typeof code === 'string') return code as OutreachErrorCode;
    }
    return undefined;
}
```

---

## 4. Screens and behaviour

### 4.1 Routes and files

| Route | File | What it shows |
|---|---|---|
| `/messages?month=YYYY-MM` | `app/messages/page.tsx` | Month summary. **This is the SMS link target, so the path and parameter must be exactly this.** |
| `/messages/property/[propertyId]?month=YYYY-MM` | `app/messages/property/[propertyId]/page.tsx` | One property's updates for the month |
| `/messages/contacted` | `app/messages/contacted/page.tsx` | Recently contacted |
| `?item={itemId}` on the property and contacted pages | `components/messages/message-card.tsx` | The card, as a modal or bottom sheet. Keeping it in the URL makes the phone's back button close it and makes it linkable |

Suggested shared pieces, in `components/messages/`:
- `month-switcher.tsx`: ‹ December 2026 ›.
- `kind-badge.tsx`: icon and label per `OutreachKind`.
- `status-badges.tsx`: Overdue and New.
- `mark-contacted.tsx`.
- `recommendations-section.tsx`.

Shared helpers go in `lib/outreach-dates.ts` (see §5).

All three pages use `useSearchParams`, so **wrap each page body in `<Suspense>`**, as
`app/billing/success/page.tsx` does, or `next build` fails. In the dynamic route, read `propertyId`
with `useParams()`.

### 4.2 Month page: `/messages`

- **Header:**
  - title "Messages";
  - the month switcher (previous and next month; the month label comes from the response's `month`);
  - a link to **Recently contacted**.
- **Summary line:** "**4 updates** across **2 properties**", using `pending_update_count` and
  `property_count`. Add an "**N overdue**" badge when `overdue_update_count > 0` and "**N new**" when
  `new_update_count > 0`.
- **Property rows** come in the server's order (next date, then address), showing:
  - address and homeowner;
  - the count;
  - "Next: Dec 4";
  - Overdue and New badges when that property's counts are above 0.

  Tapping a row goes to `/messages/property/{id}?month={month}`.
- **First load:** if the URL has no `month`, call `getMonth()` without it, then `router.replace` the URL
  to `?month={response.month}`. Every later link then carries an explicit month.
- **Empty month:** "No updates in December. Nothing is due this month." Keep the month switcher visible.
- Loading, error with Retry, and dark mode as on the existing pages.

### 4.3 Property page: `/messages/property/[propertyId]`

- **Back** goes to `/messages?month={month}`.
- **Header:** address, then homeowner.
- **Item rows** in the server's order (by `outreach_on`), showing:
  - date;
  - kind badge;
  - title;
  - `reason`, clamped to 2 lines;
  - Overdue and New badges.

  Tapping a row sets `?item={item_id}` and opens the card.
- **When the card reports a contact or a change,** refetch this page so the item drops out of pending.
- **404:** "This property isn't available. It may have been transferred." Include a link back to
  Messages.

### 4.4 The card (`message-card.tsx`)

Open it by calling `getCard(itemId)`. Guard against late responses: keep the requested ID in a ref and
ignore responses for any other ID, as `AlertDetailModal` does with `activeMessageIdRef`.

**Header:**
- title;
- "homeowner • address";
- formatted `outreach_on`;
- kind badge;
- Overdue and New badges when opened from a list that flagged them (pass them in as props);
- **a "Contacted on Dec 15" chip** when `contact` is set.

**Withdrawn** (`withdrawn: true`): show a neutral banner, "This update was withdrawn (transfer, system
change or billing hold). Nothing to send." Hide or disable Copy, Prepare and Mark contacted.

**Section 1: "Why it's due" and "Message to {homeowner}"**
- Show `reason` in the blue "Why this matters" style from the existing modal.
- **Draft:**
  - `ready`: show `draft.text`.
  - `not_prepared` or `stale`, and not withdrawn: **call `prepare(itemId)` automatically, once per
    open.** Use a ref so React StrictMode's double effect in development doesn't call it twice; the
    backend is idempotent either way. Show a skeleton, then the text from the returned card. Preparing
    may look up a local event once per draft version. That's expected and bounded.
- **Copy message** button. **Copy what the server returns from `copy()`, not the text on screen,** so
  the Realtor never copies an outdated draft. Use the iOS-safe clipboard pattern in §5.4.
  - Success: show "Copied" for about 2 seconds. Copying records nothing, and the update stays pending.
  - `draft_stale` or `draft_not_ready`: call `prepare()` and show the new text with the notice "This
    update changed. Review the updated message, then copy again." **Never auto-copy the new text.**
  - `withdrawn`: switch to the withdrawn state.
- **Anniversary** (`anniversary_year != null`): reuse the card-image block from `AlertDetailModal`,
  including `propertyAPI.getAnniversaryCard(itemId)`, its loading text and "Try again". It loads
  lazily after the main card.

**Section 2: Contractor recommendations** (only when `recommendations_available`)
- Note above it: "Share these only if {homeowner} asks."
- **Show recommendations** button, then call `getRecommendations(itemId)`. Keep the result in component
  state only, so it's gone when the card closes.
- **Results:**
  - list the contractors, reusing the contractor rows from `AlertDetailModal` (rating, phone link,
    website, address);
  - a **Copy recommendations** button copies `copy_text`;
  - use the heading "Recommended {trade}s", or plain "Recommendations" when there's no trade.
- **No results** (`contractors` empty): "No highly rated {trade}s found nearby."
- **No ZIP code** (`available: true`, empty, no call made): the same empty message.
- Copying recommendations records nothing.

**Mark contacted**
- Show it when the update isn't contacted and isn't withdrawn.
- It opens an inline panel:
  - "When did you reach {homeowner}?";
  - a native `<input type="date">` defaulting to today, with `max` set to today;
  - **Confirm**, which calls `complete(itemId, date)`.
- **Success** (including `already_recorded: true`):
  - show the "Contacted on {date}" chip;
  - hide the button;
  - tell the parent page to refetch.
- **`already_contacted`:** show "Already marked contacted on {date}". The date is in the message. Then
  refetch the card.
- **`future_date`:** "The contact date can't be in the future." This can happen around midnight,
  because the server checks against Eastern time.
- After contact the card **stays fully usable**: copy and recommendations still work.

### 4.5 Recently contacted: `/messages/contacted`

- Call `getContacted(50)`.
- Rows, newest first, show:
  - "Contacted Dec 15";
  - title and kind badge;
  - address and homeowner;
  - the original date (`outreach_on`).
- Tapping a row opens the same card via `?item={item_id}`. This is how a Realtor shares contractors
  days later.
- When `item_id === null`, show the row muted, with no tap action and the note "No longer in the
  schedule".
- Empty state: "Nothing marked contacted yet."

### 4.6 Navigation and links

- **Sidebar** (`common/sidebar/index.tsx`):
  - add `{ id: "messages", label: "Messages", icon: MessageSquare, href: "/messages" }` right after
    Dashboard (`MessageSquare` is already imported);
  - in `getActiveId`, map `pathname.startsWith('/messages')` to `'messages'`.
- **Header** (`common/layout/index.tsx`):
  - add a `pathname.startsWith("/messages")` branch: title "Messages", with back set to
    `router.back()`;
  - on `/messages` itself, use `showBack={false}` and the same Add Property action as the dashboard
    branch.
- **Dashboard:** in `components/dashboard/stats/index.tsx`, change the "View Touchpoints" link
  `href` from `/upcoming-touchpoints` to `/messages`. The locked scope says "View Touchpoints opens the
  queue". Leave the stat value alone.

### 4.7 Returning to the same month after login

The SMS link must land on `/messages?month=…` even when the Realtor is logged out. Today every route
sends a bare `/login` and then `/dashboard`.

1. Add to `lib/api.ts`:
   ```ts
   /** Only same-site relative paths; never auth pages; otherwise null (prevents open redirects). */
   export function safeNextPath(raw: string | null | undefined): string | null {
       if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('://') || raw.includes('\\')) return null;
       if (raw.startsWith('/login') || raw.startsWith('/signup')) return null;
       return raw;
   }
   export function loginUrlFor(path: string): string {
       const next = safeNextPath(path);
       return next ? `/login?next=${encodeURIComponent(next)}` : '/login';
   }
   ```
2. **Layout guard** (`common/layout/index.tsx`): replace `router.replace("/login")` with
   `router.replace(loginUrlFor(window.location.pathname + window.location.search))`.
3. **Session expiry in `apiRequest`:** in both `window.location.href = '/login'` branches, use
   `loginUrlFor(window.location.pathname + window.location.search)`.
4. **Login page** (`app/login/page.tsx`):
   - read `next` with `useSearchParams`, wrapping the page in `Suspense`;
   - after a successful login, **and** in the "already authenticated" effect, use
     `router.replace(safeNextPath(next) ?? "/dashboard")`;
   - pass `next` on the "Sign up" link too, if that's easy.
5. Logging out from the sidebar still goes to a plain `/login`.

---

## 5. Pitfalls (each of these breaks something real)

1. **Date-only strings.** `new Date("2026-12-04")` is parsed as **UTC midnight**, so in US timezones it
   displays **Dec 3**. Never build a `Date` from `outreach_on`, `next_outreach_on` or `contacted_on`.
   Parse the parts:
   ```ts
   export function parseDay(s: string) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
   export function formatDay(s: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) {
       return parseDay(s).toLocaleDateString('en-US', opts);
   }
   export function todayISO() { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }
   ```
   Full timestamps (`recorded_at`, `rendered_at`) are fine with `new Date(...)`.
2. **Month arithmetic** works on the `"YYYY-MM"` string: `shiftMonth("2026-12", 1) === "2027-01"`.
   Format labels with `parseDay(month + "-01")`. Never derive the "current month" in the browser; omit
   the parameter and use the server's `month` (§4.2).
3. **`useSearchParams` needs `<Suspense>`** in this Next.js version, or the build fails.
4. **Late responses.** Switching months or items quickly can paint the wrong data. Guard with a ref to
   the requested key, as `AlertDetailModal` does.
5. **Copying on iOS Safari.** `navigator.clipboard.writeText()` called *after* awaiting a network
   request is rejected on iOS, because the tap no longer counts as a user gesture. Pass a *promise* to
   `ClipboardItem` inside the tap handler, and fall back to `writeText`:
   ```ts
   export async function copyFromServer(getText: () => Promise<string>): Promise<void> {
       if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
           const blob = getText().then(t => new Blob([t], { type: 'text/plain' }));
           try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]); return; }
           catch (e) { if (e instanceof ApiError) throw e; /* fall through to writeText */ }
       }
       await navigator.clipboard.writeText(await getText());
   }
   ```
   Call it as `copyFromServer(() => outreachAPI.copy(id).then(r => r.text))`. If the clipboard is
   blocked, select the text in the box and show "Couldn't copy automatically. Press and hold to copy."
6. **Paid calls.** Never call `getRecommendations` or `getAnniversaryCard` from a list, and never on a
   timer. `prepare` runs at most once per card open, and only when the draft isn't ready.
7. **Open redirects.** Only redirect to `safeNextPath(...)`, never to a raw `next` value.
8. **Withdrawn updates** can still be opened from a link. Always handle `withdrawn: true` and the
   `withdrawn` 409.
9. **Dark mode and 375 px.** Every new surface needs `dark:` classes and must fit a 375 px screen
   without sideways scrolling.

---

## 6. Build order

| # | Task | Done when |
|---|------|-----------|
| T1 | Types, `outreachAPI`, `getOutreachErrorCode`, `safeNextPath`/`loginUrlFor` in `lib/api.ts`; date helpers and `copyFromServer` in `lib/outreach-dates.ts` | `npm run build` type-checks |
| T2 | Return to the page after login (§4.7) | Logged out, opening `/messages?month=2026-12` leads to login, then **back to that URL**. An external `next=https://evil.com` falls back to `/dashboard` |
| T3 | Sidebar item, header title, dashboard link (§4.6) | Messages is highlighted on all `/messages*` pages; "View Touchpoints" opens `/messages` |
| T4 | Month page (§4.2) | Totals match the API; the month switcher works; the empty state works; the URL always has `?month=` |
| T5 | Property page (§4.3) | Items in date order with badges; 404 handled |
| T6 | Card section 1: draft and copy (§4.4) | Auto-prepare runs once; copying a ready draft works on iPhone Safari; the stale-draft flow shows the new text without copying it |
| T7 | Mark contacted (§4.4) | The update leaves the property list and month totals; it's idempotent; future dates and a different date are handled |
| T8 | Recommendations (§4.4) | One request per tap; list and copy work; nothing is stored |
| T9 | Recently contacted (§4.5) | Newest first; reopening a card shows contractors; `item_id: null` rows are inert |
| T10 | QA (§7), `npm run lint`, `npm run build`, CHANGELOG, PR into `dev` | All checks in §7 pass |

---

## 7. Acceptance checklist (manual)

Run at **375 px (phone)** and on desktop, in **light and dark** themes:

1. **SMS link while logged out:** `/messages?month=YYYY-MM` leads to login, then back to that same
   month.
2. **Month totals:** with a test account where property A has 3 updates, B has 1 and C has 0 in the
   month, the page shows "4 updates across 2 properties". A and B are listed (A first, by next date);
   C isn't.
3. **Property A** shows its 3 updates in date order, with the dates shown correctly. **Check the day
   isn't one earlier than the API's `outreach_on`.**
4. **Opening an update** shows why it's due and the homeowner message. The browser's Network tab shows
   no recommendations request until the button is tapped.
5. **Copy** puts the message on the clipboard, including on iPhone Safari. **The update is still
   pending** afterwards, and the month count is unchanged.
6. **Mark contacted** with a date 3 days ago:
   - the card shows "Contacted on …";
   - after closing, the update is gone from the property list and the month count drops by 1;
   - it appears first in Recently contacted.
7. **Repeating** Mark contacted with the same date does nothing new. A different date shows the
   "already marked contacted" message.
8. **Reopening from Recently contacted:** tap **Show recommendations** to see the list, then **Copy
   recommendations**. Exactly one recommendations request per tap. The contact date is unchanged.
9. **An anniversary update** shows the card image (lazy). An update with no trade has no
   recommendations section.
10. **Withdrawn and transferred:** a withdrawn update shows the banner with copy and contact disabled.
    A transferred or someone else's property or update shows the friendly not-found state.
11. **Overdue and New** (needs a sent monthly text for the account): carried-over updates show
    **Overdue** in the current month, and updates added after the text show **New**.
12. **Navigation:** the phone's back button closes the card (`?item=` is removed). The sidebar
    highlights Messages. The dashboard's "View Touchpoints" opens `/messages`.
13. `npm run lint` and `npm run build` pass with no new warnings in the changed files.

---

## 8. Out of scope and open decisions

- **The existing Upcoming Touchpoints and Recent Alerts pages stay as they are.** Whether to retire them
  is a product decision for later.
- **A contact date can't be undone or corrected yet;** the backend has no endpoint for it. Don't build
  an undo.
- **There's no mid-month extra text.** "New" badges are how later additions are surfaced.
- **The monthly text's wording is owned by the backend;** don't hard-code it in the frontend. Product
  may revise the "carried over" phrasing.
- **The Contractors sidebar item stays locked.** The per-client contractor directory is a separate
  feature.
