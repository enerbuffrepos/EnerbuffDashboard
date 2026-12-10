## Environment commands

- LOCAL: npm run start:local (also npm start). Uses the local API http://127.0.0.1:4000. Start the backend using npm run start:local. Registration/reset email OTP: 123456, without email delivery.
- DEV: npm run start:dev. The local dashboard proxies /dashboard to https://dev.api.enerbuff.com using the trusted DEV dashboard origin https://dev.dr.enerbuff.com. This uses real DEV data and AWS SES email OTP. The hosted DEV dashboard is https://dev.dr.enerbuff.com/overview.
- PROD: npm run start:prod refuses to start until production is configured.

Stop the current Angular server before changing environments; no proxy file editing is required. Build using npm run build:local or npm run build:dev. DEV builds retain relative /dashboard URLs for same-origin deployment, where the web server proxies to the DEV backend. Dashboard sign-in remains email/password. OTP is required for registration and password reset only.

# Enerbuff Operations Console

Angular staff dashboard connected to the existing Express/PostgreSQL backend. Includes overview metrics/charts, organizations and members, user memberships and last logins, approval review, activity, support, CSV export, search, filters and responsive navigation.

## Run

Start the backend on port 4000 after applying migrations through 015 (`npm run db:migrate` in the backend repository). Then, in this repository:

```sh
npm install
npm start
```

Open `http://localhost:4200`. The Angular dev proxy forwards `/dashboard` to `http://127.0.0.1:4000`. Restart `ng serve` after changing proxy configuration.

Choose Register, enter an organization email name (the domain defaults to `@enerbuff.com`), send and verify the email OTP, then set and confirm an 8–12 character password. Email is the account identifier; there is no separate user ID. Subsequent sign-in uses organization email and password without an OTP. Dashboard accounts remain separate from customer app accounts and retain the existing admin role.

**Forgot or reset password** sends a separate-purpose email OTP to the registered company email. After verification, set and confirm a new 8–12 character password. Successful reset revokes all prior dashboard sessions. OTPs expire after five minutes, have five verification attempts, and can be resent after 60 seconds with a five-send hourly limit per email and purpose. Completing registration/reset requires a single-use backend verification proof; UI state cannot bypass it.

Deploy the backend email integration and migrations through 015 with this frontend. Migration 015 removes the separate dashboard username column while retaining account IDs, emails, passwords, verification state, sessions and audit relationships. Configure SES as described in the backend's `docs/dashboard-email-setup.md`. DEV has no fixed-code fallback if SES is unavailable. LOCAL explicitly uses 123456 without delivery. **Existing dashboard accounts are not automatically marked email-verified:** their first sign-in after migration 014 requires the email OTP reset flow. Sign-in requires email; previous standalone user IDs are no longer accepted. No live database migration or server environment configuration is performed by changing these files.

## Project structure

```text
src/app/
  auth/                         Staff registration, email OTP, sign-in and reset
  core/
    dashboard-store.ts          Shared state and backend actions
    models/dashboard.models.ts API and domain types
  pages/
    overview/                  Network overview
    dr-dashboard/              DR reporting and calculations
    dr-events/                 Event composition, editing and history
    workspace/                 Organization, user, approval, activity and support views
  shared/
    components/organization-details/ Organization profile dialog
    utils/csv.ts               CSV encoding and download
    icon.ts                    Shared SVG icons
```

Routed pages are loaded on demand. Feature tests sit beside their components and helpers. The shared store maintains organization and member indexes for table lookups; API URLs, session handling, polling intervals and page behavior remain the same. TypeScript checks for unused imports and parameters during builds.

## Backend integration

`src/app/core/dashboard-store.ts` holds typed API state and asynchronous actions through Angular HttpClient. Staff sessions use HttpOnly cookies; no password or session token is stored in browser storage. The application checks the staff session before rendering dashboard data. Session expiry returns to sign-in and clears fetched records. Sign-out revokes the backend session.

The store fetches `/dashboard/snapshot` after sign-in and every 15 seconds while the browser page is visible, also refreshing on focus and after saved actions. Errors retain the previous data and show a visible stale-data warning. This is periodic refresh rather than a streaming real-time connection.

Charts load real registrations and recorded customer sign-ins for the selected 7/30/90-day period, using IST dates. Login tracking begins at migration 008; earlier login events are not reconstructed. Unique people and organization memberships are counted separately. Staff users never contribute to customer registration/login metrics. Meter telemetry is not available; flexible capacity is calculated from saved selected assets and quantities.

Approvals and support changes persist in the backend. Member approvals require a chosen non-admin role. Permanent profile-deletion requests are displayed read-only. Production staff access control is enforced by the backend, not by hiding client-side routes.

## User registration dates

The Users table shows **Joined on** in IST, a **NEW** badge for the last seven IST calendar days (including today), registration filters for today/7/30 days, and newest-first or oldest-first sorting. CSV exports follow the active filters and sort and include the registration date and NEW status. Missing dates display as Not recorded and sort last.

Each API user row represents a membership. Registration is derived from the earliest recorded membership per `userId` across the complete snapshot, before search, role or status filters. Joining another organization does not reset this date or make an existing person new again. This reflects available membership history, not the initial OTP/account-creation timestamp. Organizations and their table are unchanged.

## DR events

**DR Dashboard** (`/dr-dashboard`) summarizes saved events and their current organization responses, with all-time or last 7/30/90 IST-day filters based on event creation time. It shows scheduled lifecycle counts, accepted/declined/pending invitations, modified acceptances, response rates, a seven-day creation chart and recent events. Modified acceptances are included in accepted counts; responses count organization invitations across events, not unique users. Removed invitations are reported separately and excluded from response rates. Completion reflects the scheduled end, not measured energy reduction.

The dashboard uses the existing authenticated `GET /dashboard/dr-events` endpoint and follows every history cursor before publishing totals. Refresh failures preserve the last complete snapshot. It refreshes with the workspace snapshot and supports CSV export plus direct links to event response history. No backend migration or authentication change is required. For substantially larger histories, replace full-history loading with a server-side reporting endpoint.

To edit a future event, open **Event history**, select the event, and choose **Edit event**. The existing title, message, date, and start time populate the form. Duration stays at 60 minutes and targeted organizations remain unchanged. **Save changes** updates the existing event and notifies its approved members; **Cancel edit** leaves it unchanged. Events that have started are read-only, enforced by the backend. Missing organization invitations also prevent editing.

Edits use authenticated `POST /dashboard/dr-events/:id/edit` with the usual event payload plus `expectedRevision`. History exposes `revision` (initially 1); stale edits return 409 so simultaneous changes cannot silently overwrite each other. Retrying a saved edit with the same request ID does not send duplicate notifications. Schedule changes clear current accept/decline confirmations and reminder tracking, allowing organizations to confirm the new time and receive a fresh reminder. Earlier response audit entries remain in history. Title/message-only changes preserve current confirmations. Update notifications expose the revised `drEvent` data to the customer app.

Open **DR Events** from the sidebar to search registered organizations, filter by approval status, and select approved organizations. Select all applies to every approved organization matching the current filters, across pages. Hidden selections remain selected until cleared.

Enter a title, message, event date, and start time, then choose **Trigger event**. Start times are whole-hour choices with AM/PM, such as **6:00 PM**. Duration is displayed in a read-only field fixed at **60 minutes**, and end time is calculated automatically, such as **7:00 PM**. All times use IST (Asia/Kolkata), and the start must be in the future. An 11:00 PM event ends at 12:00 AM the next day, explicitly shown in the preview. The backend also enforces whole-hour starts and exactly 60 minutes. Triggering creates in-app notifications immediately to announce the scheduled event to approved members. This action does not dispatch SMS, email, or device push notifications, and does not control equipment.

The page posts `{ requestId, organizationIds, title, message, startsAt, endsAt, timeZone }` to the authenticated `POST /dashboard/dr-events` endpoint. `startsAt` and `endsAt` are UTC ISO timestamps converted from the IST inputs, and `timeZone` is `Asia/Kolkata`. The backend validates the schedule and selection and writes event audit records and notifications in one transaction. It returns `{ eventId, organizationCount, notificationCount }`. The request ID is reused for retries of an unchanged draft, preventing duplicate notifications after an uncertain network response. Failed submissions retain the selection and draft. Each selected organization must have an approved member.

The customer app's `GET /auth/notifications` response includes a `drEvent` object on event notifications: `{ eventId, title, message, startsAt, endsAt, timeZone, durationMinutes }`. The app can use those fields to render separate Date and Time tiles as in the event card design; notification text also includes the formatted date and time range. Other notification types return `drEvent: null`. Event acceptance, commitment changes, incentives, and recommended actions are separate features.

The endpoint is implemented in the sibling backend repository's `src/dashboard/dr-events.js`, with its route in `src/dashboard/router.js` and tests in `test/dr-events.test.js`. Deploy those backend changes with this frontend; the existing notification and audit tables are reused, so no new migration is required. Restart the backend if it is not running in watch mode.

For deployment, serve Angular with an `index.html` fallback and proxy `/dashboard` to the backend on the same origin. See the backend's `src/dashboard/README.md` for endpoints, database records and registration-policy details.

## Checks

```sh
npm run build
npm test -- --watch=false
```
