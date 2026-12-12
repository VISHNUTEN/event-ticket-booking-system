# Development Roadmap — Event Ticket Booking System

- **Start:** December 12, 2026 (afternoon IST)
- **Target Deadline:** December 13, 2026, 10:00 PM IST (~33 hours total window, leaving ~3–4 hours of buffer before submission)
- **Workflow Rule:** Backend features follow **Red-Green-Refactor** Git commits with `Co-authored-by` trailers wherever AI tools assist.

---

## Schedule Overview

| Day | Time Window (IST) | Phases |
|---|---|---|
| **Day 1 (Dec 12)** | 1:30 PM – 4:30 PM | Phase 1 (Project Setup), Phase 2 (Database), Phase 3 (Backend Skeleton) |
| **Day 1 (Dec 12)** | 4:30 PM – 10:30 PM | Phase 4 (Authentication), Phase 5 (Event Management), Phase 6 (Booking & Cancellation) — all via TDD |
| **Day 2 (Dec 13)** | 9:00 AM – 11:30 AM | Phase 7 (Backend Automated Testing Sweep, Edge Cases & Test Report) |
| **Day 2 (Dec 13)** | 11:30 AM – 4:30 PM | Phase 8 (Frontend SPA in React + Tailwind & Component Tests) |
| **Day 2 (Dec 13)** | 4:30 PM – 6:30 PM | Phase 9 (Full-Stack Integration, Bruno Collection & Manual Verification) |
| **Day 2 (Dec 13)** | 6:30 PM – 8:30 PM | Phase 10 (README, Bruno Docs, Screenshots, `prompts/` AI History) |
| **Day 2 (Dec 13)** | 8:30 PM – 10:00 PM | Phase 11 (Final Verification, Secret Scan, Git Bundle / GitHub Push & Buffer) |

---

## Phased Execution Plan

### Phase 1 — Project Setup
- **Goal:** Initialize a fresh Git repository and workspace scaffolding for backend and frontend.
- **Deliverables:**
  - Fresh `git init` with `.gitignore` (ignores `node_modules`, `.env`, secrets, build artifacts, test DBs, and any Bruno local `.env` / secret files; no code reused from prior katas).
  - `bruno/` initialized with `bruno.json` and `environments/local.bru` (`baseUrl: http://localhost:4000/api` and empty runtime placeholder variables `customerToken`, `adminToken`, `eventId`, `bookingId`; no passwords, JWT secrets, or real tokens).
  - `backend/` initialized with TypeScript, Express, Zod, Vitest, Supertest, Prisma, and `.env.example`.
  - `frontend/` initialized with Vite, React, TypeScript, Tailwind CSS, and `.env.example`.
  - Root `docs/` preserved and initial project structure committed.
- **Acceptance Criteria:**
  - `git log` shows a clean initial commit dated after assessment receipt.
  - Both `backend` and `frontend` toolchains build and run empty/hello checks without errors.
  - `bruno/environments/local.bru` contains only safe non-secret defaults.

---

### Phase 2 — Database
- **Goal:** Implement the persistent SQLite schema, migrations, and seed script.
- **Deliverables:**
  - `backend/prisma/schema.prisma` defining `User`, `Event`, and `Booking` models with all constraints and indexes from `DATABASE_DESIGN.md`.
  - Initial Prisma migration applied to persistent `dev.db` (and test helper for `test.db`).
  - `backend/prisma/seed.ts` creating a default `ADMIN` account, sample `CUSTOMER` account, and sample upcoming events.
- **Acceptance Criteria:**
  - `npx prisma migrate dev` succeeds cleanly on a fresh environment.
  - Unique constraints on `users.email` and `events.event_code` and foreign keys on `bookings` are active in SQLite.
  - Seed script runs idempotently.

---

### Phase 3 — Backend Foundation
- **Goal:** Set up Express application structure, error handling, validation middleware, and health check.
- **Deliverables:**
  - `app.ts`, `server.ts`, `config/env.ts`, `utils/appError.ts`.
  - `middleware/validate.middleware.ts` and `middleware/error.middleware.ts`.
  - `GET /api/health` smoke test.
- **Acceptance Criteria:**
  - Express app starts cleanly and separates HTTP wiring (`app.ts`) from port binding (`server.ts`) so Supertest can test `app` directly.
  - Invalid JSON or Zod validation errors return the standardized error response format.

---

### Phase 4 — Authentication & Authorization (TDD)
- **Goal:** Implement registration, login, JWT verification, and Admin role guard using Red-Green-Refactor.
- **Deliverables:**
  - Failing tests -> passing implementation -> refactor commits for:
    - `POST /api/auth/register` (password hashing, duplicate email check, forced `CUSTOMER` role)
    - `POST /api/auth/login` (password verification, signed JWT)
    - `authenticate` JWT middleware (`401` on missing/invalid/expired tokens)
    - `requireAdmin` role middleware (`403` for non-admin users)
- **Acceptance Criteria:**
  - Git history clearly shows Red -> Green -> Refactor commits for auth.
  - All auth unit and integration tests pass.

---

### Phase 5 — Event Management (TDD)
- **Goal:** Implement Admin event CRUD, upcoming event listing, search/filtering, and add-seats endpoints via TDD.
- **Deliverables:**
  - Red -> Green -> Refactor commits for:
    - `POST /api/events` (Admin-only, unique `eventCode`)
    - `GET /api/events` (Protected, upcoming events only)
    - `GET /api/events/search` (Protected, filters by `name`, `venue`, `category`, `startDate`/`endDate`, `minPrice`/`maxPrice`)
    - `PUT /api/events/:id` (Admin-only, unique `eventCode` conflict check)
    - `DELETE /api/events/:id` (Admin-only, safe handling when bookings exist)
    - `POST /api/events/:id/add-seats` (Admin-only, positive whole integer check)
- **Acceptance Criteria:**
  - Duplicate `eventCode` on create or update returns `409 Conflict`.
  - Past events are excluded from `GET /api/events`.
  - Non-admin requests to admin endpoints return `403 Forbidden`.

---

### Phase 6 — Booking and Cancellation (TDD)
- **Goal:** Implement transactional ticket booking, user booking history, and cancellation with seat restoration via TDD.
- **Deliverables:**
  - Red -> Green -> Refactor commits for:
    - `POST /api/events/:id/book` (integer `>= 1`, `<= seatsAvailable`, future event only, price snapshot, atomic seat decrement)
    - `GET /api/bookings/me` (logged-in user's bookings only)
    - `POST /api/bookings/:id/cancel` (owner-only, before event start, marks `cancelled`, prevents double cancel, restores `seatsAvailable`)
- **Acceptance Criteria:**
  - Failed booking attempts never modify `seatsAvailable`.
  - Historical `totalPrice` remains unchanged even if event `ticketPrice` is later edited.
  - Concurrent booking/cancellation tests behave atomically without negative seats or double-refunded seats.

---

### Phase 7 — Automated Testing & Coverage Report
- **Goal:** Close any backend automated coverage gaps, add edge-case tests, and produce the automated test report deliverable. *(Strictly automated TDD verification — manual Bruno testing is kept separate in Phase 9.)*
- **Deliverables:**
  - Complete backend unit (`backend/tests/unit/`) and Supertest integration (`backend/tests/integration/`) suites covering every rule in `TESTING_STRATEGY.md`.
  - Generated automated test & coverage report saved in `backend/tests/reports/`.
- **Acceptance Criteria:**
  - 100% of automated backend Vitest/Supertest tests pass with zero skipped tests.
  - Coverage report confirms high coverage across services, middleware, and controllers.

---

### Phase 8 — Frontend SPA (React + Tailwind)
- **Goal:** Build a responsive, clean, user-friendly SPA connected to the backend API, with frontend component tests.
- **Deliverables:**
  - Auth pages: Login & Registration forms with validation and error display.
  - Upcoming Events Dashboard: responsive grid/cards, search & filter bar (`name`, `venue`, `category`, date range, price range).
  - Booking modal/control: ticket quantity selector; **"Book"** button disabled when `seatsAvailable === 0` or event has already started.
  - **My Bookings** page: booking history with status badge and **"Cancel"** button enabled only when booking is `confirmed` and event hasn't started.
  - **Admin Panel / Controls**: visible only to Admin users to add, edit, delete events and add seats.
  - Frontend component tests in `frontend/src/tests/` (Vitest + React Testing Library) covering critical UI states (disabled "Book" button, "Cancel" button visibility, auth/admin UI).
- **Acceptance Criteria:**
  - All required frontend features from the PDF work smoothly on desktop and mobile viewports.
  - UI handles loading states, API error messages, and empty states cleanly.
  - All frontend component tests pass.

---

### Phase 9 — Full-Stack Integration, Bruno Collection & Manual Verification
- **Goal:** Verify backend + frontend + SQLite database working together end-to-end, and populate/smoke-test the Bruno collection for manual API verification. *(Bruno complements automated tests and does not replace Vitest/Supertest.)*
- **Deliverables:**
  - Complete `bruno/` API collection organized into `Authentication/`, `Events/`, `Event Search/`, `Bookings/`, and `Admin Operations/` with `environments/local.bru` (`baseUrl`), `bru.setVar` runtime capture scripts (`customerToken`, `adminToken`, `eventId`, `bookingId`), successful & unsuccessful scenarios, example requests, and expected response docs/assertions.
  - End-to-end manual walkthrough of Customer and Admin journeys against live local servers (Frontend UI + Bruno collection smoke verification).
  - CORS, environment variables, date/timezone formatting, and token expiry handling verified.
  - Any UI or API friction fixed and covered by automated tests.
- **Acceptance Criteria:**
  - Customer can register -> log in -> search events -> book tickets -> see reduced seat count -> view My Bookings -> cancel booking -> see restored seats.
  - Admin can log in -> create event -> edit event -> add seats -> delete unbooked event.
  - Bruno collection imports cleanly and runs success/error scenarios against `{{baseUrl}}` without committing any passwords, JWT secrets, or real tokens.

---

### Phase 10 — Documentation, Screenshots & AI Logs
- **Goal:** Complete every non-code deliverable required by the assessment PDF and document Bruno usage.
- **Deliverables:**
  - `bruno/README.md` explaining how to import the Bruno collection, configure local non-committed credentials, and run requests/folders.
  - Screenshots of key flows saved under `screenshots/`.
  - Comprehensive `README.md` with project overview, local setup instructions (backend + frontend + seed admin credentials), Bruno collection guide (linking `bruno/README.md`), screenshots, test report summary, and the mandatory **`"My AI Usage"`** section.
  - Unedited raw AI chat history exported/saved inside `prompts/` for every session used.
- **Acceptance Criteria:**
  - A fresh developer can follow `README.md` (and `bruno/README.md`) from scratch and run both apps, automated tests, and Bruno requests without guesswork.
  - `prompts/` contains complete, unedited, non-summarized conversation logs (with any secrets/paths redacted only if needed).

---

### Phase 11 — Final Verification & Submission
- **Goal:** Perform final quality audit and package submission before **December 13, 2026, 10:00 PM IST**.
- **Deliverables:**
  - Clean full run of backend & frontend builds and all automated test suites (Vitest + Supertest + React Testing Library) after final edits.
  - Git history audit (commit dates, Red-Green-Refactor clarity, `Co-authored-by` trailers) and secret scan confirming no passwords, JWT secrets, or real tokens exist in `bruno/` or anywhere in Git history.
  - Either public GitHub repository link OR verified Git bundle (`git bundle create <your-full-name>.bundle --all` + `git bundle verify`).
  - *(Optional)* Live deployment link if time permits within buffer.
- **Acceptance Criteria:**
  - No uncommitted changes (`git status` clean).
  - All automated tests pass, `README.md` links/screenshots resolve properly, zero secrets exist in tracked files, and `.bundle` (if used) passes `git bundle verify`.
