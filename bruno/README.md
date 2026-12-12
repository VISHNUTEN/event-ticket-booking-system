# Bruno API Collection — Event Ticket Booking System

This folder contains the version-controlled Bruno (`v4.4.0+`) API collection for **manual and interactive API verification**.

> **Note:** Bruno supplements — and **never replaces** — the automated `Vitest` + `Supertest` TDD test suite in `backend/tests/`.

---

## Folder Structure (26 Requests)

1. **`Authentication/` (5 requests)** — Customer registration (`201`), duplicate email (`409`), customer login (`200`), admin login (`200`), invalid credentials (`401`).
2. **`Admin Operations/` (8 requests)** — Create event (`201`), duplicate event code (`409`), customer forbidden (`403`), update event (`200`), add seats (`200`), invalid seats (`400`), create disposable event (`201`), delete event (`200`).
3. **`Events/` (2 requests)** — List upcoming events (`200`), unauthenticated access (`401`).
4. **`Event Search/` (3 requests)** — Search by name/venue (`200`), filter by category/date/price (`200`), invalid price range (`400`).
5. **`Bookings/` (8 requests)** — Book tickets (`201`), invalid ticket count (`400`), insufficient seats (`400`), view my bookings (`200`), cancel by wrong user (`403`), cancel my booking (`200`), double-cancel (`400`), delete event with booking history (`409`).

---

## Variables & Secret Hygiene

- Environment file: `bruno/environments/local.bru`
- `baseUrl`: `http://localhost:4000/api`
- Runtime variables captured automatically in memory via `bru.setVar(...)`:
  - `customerToken`, `adminToken` (from Login/Register responses)
  - `eventId`, `disposableEventId`, `bookingId`, `createdEventCode`, `registeredEmail`
- Secret variables (`customerPassword`, `adminPassword`) are declared under `vars:secret` so Bruno **never writes passwords, JWT secrets, or live tokens into tracked `.bru` files**.

---

## How to Import & Run

### Option 1: Bruno Desktop App
1. Start the local backend (`npm run dev:backend`) with the database migrated and seeded.
2. Open **Bruno** -> **Open Collection** -> select the repository's `bruno/` folder.
3. Select the **`local`** environment in the top-right corner.
4. Open the `local` environment settings and enter local values for secret variables `customerPassword` (e.g., any password >= 6 chars for registering new test customers) and `adminPassword` (matching `SEED_ADMIN_PASSWORD` from `backend/.env`).
5. Run requests in folder order (`Authentication` -> `Admin Operations` -> `Events` -> `Event Search` -> `Bookings`) or click **Run** on the collection.

### Option 2: Bruno CLI
From the `bruno/` directory (passing local credentials via CLI flags or a gitignored `bruno/.env`, never committed):

```bash
cd bruno
npx @usebruno/cli run -r --env local \
  --env-var customerPassword="<local-test-password>" \
  --env-var adminPassword="<your-seeded-admin-password>"
```
