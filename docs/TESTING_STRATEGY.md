# Testing Strategy (TDD Plan) — Event Ticket Booking System

This document defines the Test-Driven Development (TDD) plan for the Event Ticket Booking System, aligned with the Incubyte Assessment requirements.

---

## 1. Demonstrating Red-Green-Refactor in Git

Every backend feature and business rule will follow strict **Red-Green-Refactor** cycles, clearly visible in Git history:

1. **RED commit (`test: ...`):**
   - Write automated unit and/or integration tests for the next slice of functionality *before* writing production code.
   - Run `npm test` and verify the new tests fail for the expected reason.
   - Commit the failing tests (e.g., `test: add failing tests for duplicate event code validation`).
2. **GREEN commit (`feat: ...`):**
   - Write the minimum clean code required to make the failing tests pass.
   - Run `npm test` and verify all tests pass.
   - Commit the passing implementation (e.g., `feat: enforce unique eventCode in EventService`).
3. **REFACTOR commit (`refactor: ...`):**
   - Improve structure, extract shared helpers, remove duplication, or tighten types without changing behavior.
   - Re-run `npm test` to confirm all tests still pass.
   - Commit the cleanup (e.g., `refactor: extract event validation helper in EventService`).

> **AI Co-Authorship Rule:** Every commit created with AI assistance includes **two empty lines** followed by:
> ```text
> Co-authored-by: <AI Tool Name> <AI@users.noreply.github.com>
> ```

---

## 2. Test Levels & Tooling

| Layer | Tools | Scope |
|---|---|---|
| **Backend Unit Tests** | `Vitest` | Service business logic, edge-case validation, price calculation, date comparisons |
| **Backend Integration Tests** | `Vitest` + `Supertest` + Test SQLite DB | Full HTTP request lifecycle (`routes -> middleware -> controller -> service -> Prisma -> SQLite`) |
| **Frontend Component Tests** | `Vitest` + `React Testing Library` | Auth forms, Event card ("Book" disabled states), Search filter controls, My Bookings ("Cancel" button states), Admin forms |
| **Test Report Deliverable** | `Vitest` reporter + `v8` coverage | Saved summary/report in `backend/tests/reports/` (and referenced in `README.md`) |
| **Manual / Interactive API Client** | `Bruno` (`bruno/` collection) | Interactive smoke testing, endpoint examples, and manual verification against local API (`Authentication`, `Events`, `Event Search`, `Bookings`, `Admin Operations`). **Does not replace Vitest/Supertest automated TDD tests.** |

**Automated TDD vs. Manual Bruno Testing:**
- All functional and business-rule correctness is verified automatically via `Vitest` + `Supertest` (backend) and `Vitest` + `React Testing Library` (frontend) following **Red-Green-Refactor** commits.
- The `bruno/` collection (`Authentication/`, `Events/`, `Event Search/`, `Bookings/`, `Admin Operations/`) uses `environments/local.bru` (`baseUrl = http://localhost:4000/api`) and supplements automated tests for interactive inspection, demoing happy-path and error scenarios, and documenting request/response examples—never as a substitute for automated tests.
- Bruno runtime scripts (`bru.setVar`) capture `customerToken`, `adminToken`, `eventId`, and `bookingId` in memory only; real passwords, JWT secrets, and live tokens are never committed to Git.

**Database Isolation for Integration Tests:**
- Tests run against a dedicated persistent test SQLite database (e.g., `prisma/test.db`), never an in-memory SQLite database.
- Before each test case, tables are truncated (`bookings`, `events`, `users`) in a clean transaction/helper so every test is deterministic and independent.

---

## 3. Business Rule Test Matrix

### 3.1 Authentication & Authorization

| Business Rule / Area | Test Case | Expected Result | Failure Scenario | Edge Cases |
|---|---|---|---|---|
| **User Registration** | Valid name, email, password submitted to `POST /api/auth/register` | `201 Created`, user saved with hashed password and `CUSTOMER` role, JWT returned | Duplicate email -> `409 Conflict`; missing/weak password or invalid email -> `400 Bad Request` | Email case insensitivity (`User@Test.com` vs `user@test.com`), whitespace trimming, attempting to pass `"role": "ADMIN"` in body is ignored/rejected |
| **User Login** | Valid registered email & password on `POST /api/auth/login` | `200 OK` with valid signed JWT and user object | Wrong password or unknown email -> `401 Unauthorized` | Case-insensitive email lookup, inactive/malformed payload -> `400 Bad Request` |
| **JWT Route Protection** | Request to `/api/events`, `/api/bookings/me`, etc. with valid `Bearer <token>` | Request proceeds to controller | Missing `Authorization` header, malformed `"Bearer"`, expired token, or tampered token -> `401 Unauthorized` | Empty token after `Bearer `, wrong scheme (`Basic ...`) |
| **Admin RBAC** | `ADMIN` calls `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats` | Allowed (`201`/`200`) | `CUSTOMER` calls any Admin endpoint -> `403 Forbidden` | Unauthenticated user calls Admin endpoint -> `401 Unauthorized` (checked before role check) |

---

### 3.2 Event Management & Unique Event Code

| Business Rule / Area | Test Case | Expected Result | Failure Scenario | Edge Cases |
|---|---|---|---|---|
| **Unique Event Code (Create)** | Admin creates event with unused `eventCode` | `201 Created`, event persisted with all required fields | Creating a second event with the same `eventCode` -> `409 Conflict` with clear error | `eventCode` differing only in leading/trailing spaces or case (normalize `trim().toUpperCase()` if standardized) |
| **Unique Event Code (Update)** | Admin updates event keeping its *own* `eventCode` | `200 OK`, event updated | Admin updates Event A to use Event B's `eventCode` -> `409 Conflict` | Updating other fields while omitting or keeping same `eventCode` must succeed |
| **Upcoming Events Only** | `GET /api/events` called when DB has both past and future events | `200 OK` containing only events where `dateTime > now` | Unauthenticated call -> `401 Unauthorized` | Event starting 1 second ago excluded; event starting in 1 minute included |
| **Event Search & Filter** | `GET /api/events/search` by `name`, `venue`, `category`, `startDate`/`endDate`, `minPrice`/`maxPrice` | `200 OK` with matching upcoming events | `minPrice > maxPrice` or `startDate > endDate` or invalid number/date -> `400 Bad Request` | Combined filters (e.g. `category=concert&maxPrice=1500`), empty query returns upcoming events, no matches returns `[]` |
| **Delete Event** | Admin deletes event with no bookings (`DELETE /api/events/:id`) | `200 OK`, event removed from DB | Non-existent event ID -> `404 Not Found`; non-admin -> `403 Forbidden`; event has bookings -> `409 Conflict` | Non-numeric `:id` param -> `400 Bad Request` |
| **Add Seats** | Admin posts `{ "seats": 50 }` to `POST /api/events/:id/add-seats` | `200 OK`, `seatsAvailable` increases by 50 | `seats <= 0`, float (`2.5`), missing, or non-numeric -> `400 Bad Request`; event not found -> `404` | Event has `0` seats (sold out) and Admin adds `25` -> `seatsAvailable` becomes `25` and bookable again |

---

### 3.3 Ticket Booking Rules

| Business Rule / Area | Test Case | Expected Result | Failure Scenario | Edge Cases |
|---|---|---|---|---|
| **Valid Booking** | Customer books `2` tickets for upcoming event with `10` seats at price `500` | `201 Created`; `seatsAvailable` becomes `8`; booking stored with `tickets: 2`, `totalPrice: 1000`, `status: "confirmed"`, `bookedAt` timestamp | Missing/invalid event ID -> `404` / `400` | Booking exact remaining seats (`tickets === seatsAvailable`) succeeds and leaves `seatsAvailable: 0` |
| **Ticket Count Validation** | Submit invalid `tickets` values (`0`, `-1`, `1.5`, `"2"`, `null`, `{}`) | Rejected with `400 Bad Request` and clear error; `seatsAvailable` unchanged | Non-whole or `< 1` value accepted -> test failure | Extremely large integer (`999999`) rejected cleanly; `tickets` exceeding `seatsAvailable` rejected and `seatsAvailable` remains unchanged |
| **Insufficient Seats** | Event has `3` seats left; user requests `4` tickets | Rejected (`400`/`409`) with clear message; `seatsAvailable` stays `3`; no booking created | Seat count goes negative or partial booking created | Concurrent booking race: two users simultaneously request `3` tickets when `4` remain -> only one succeeds (`201`), second fails cleanly (`seatsAvailable` ends at `1`) |
| **No Past Events** | Event `dateTime` is in the past; user sends `POST /api/events/:id/book` | Rejected with `400 Bad Request` ("Cannot book a past event"); `seatsAvailable` unchanged | Event exactly at `now` (`dateTime <= now`) must also be rejected | Event 1 minute in the future succeeds; event 1 millisecond/second in the past fails |
| **Price Snapshot Integrity** | User books `2` tickets when `ticketPrice` is `500` (`totalPrice = 1000`); Admin later updates `ticketPrice` to `800` | User's `GET /api/bookings/me` still shows `totalPrice: 1000` | Historical booking price recalculated dynamically from current event price | Price `0` (free event) calculates `totalPrice = 0` accurately |

---

### 3.4 Booking Viewing & Cancellation Rules

| Business Rule / Area | Test Case | Expected Result | Failure Scenario | Edge Cases |
|---|---|---|---|---|
| **View My Bookings** | User A calls `GET /api/bookings/me` when User A and User B both have bookings | `200 OK` with only User A's bookings and nested event details | Unauthenticated -> `401 Unauthorized` | User with zero bookings receives `200 OK` with `bookings: []` |
| **Valid Cancellation** | Booking owner cancels their `confirmed` booking before event starts (`POST /api/bookings/:id/cancel`) | `200 OK`; booking `status` becomes `"cancelled"`; `event.seatsAvailable` increases by `booking.tickets` | Non-existent booking ID -> `404 Not Found` | Cancelling a booking for an event that was sold out (`seatsAvailable: 0`) restores seats so new customers can book again |
| **Owner-Only Cancellation** | User B attempts to cancel User A's booking | Rejected with `403 Forbidden`; booking stays `"confirmed"`; `seatsAvailable` unchanged | Even an Admin who did *not* make the booking cannot cancel another user's booking via this rule (`403 Forbidden`) | Invalid `:id` format -> `400 Bad Request` |
| **Before Event Starts** | Booking owner attempts to cancel after `event.dateTime <= now` | Rejected with `400 Bad Request`; booking stays `"confirmed"`; `seatsAvailable` unchanged | Event already started 1 minute ago -> rejected | Event starting 1 minute in the future -> allowed |
| **No Double Cancellation** | Owner cancels booking once (`200 OK`), then calls `/cancel` a second time | Second request rejected (`400` or `409`); `seatsAvailable` is NOT incremented a second time | Seats restored twice on repeated cancel calls | Concurrent double-cancel requests only restore seats once |

---

### 3.5 Frontend Component & UI Verification Tests

| Component / Page | Test Focus |
|---|---|
| **Login / Register Forms** | Renders validation errors on empty/invalid inputs; submits credentials and stores auth state |
| **Events Dashboard** | Displays upcoming events; disables **"Book"** button when `seatsAvailable === 0` or `dateTime <= now` |
| **Search & Filter Bar** | Updates query filters (`name`, `venue`, `category`, date range, price range) and renders filtered results |
| **My Bookings Page** | Renders booking status and total price; hides/disables **"Cancel"** button when booking is `cancelled` or event has already started |
| **Admin Event UI** | Visible only to `ADMIN` users; supports create, update, delete, and add-seats actions |

---

## 4. Test Coverage & Report Generation

- Target: **>= 85–90% statement/branch coverage** on backend services, middleware, and controllers.
- Commands planned for `backend/package.json`:
  - `npm test` — run Vitest test suite once
  - `npm run test:watch` — interactive watch mode during Red-Green-Refactor
  - `npm run test:report` — run Vitest with `--coverage` and export a test report artifact (e.g., JSON/HTML/text summary) stored under `backend/tests/reports/` for submission.
