# Event Ticket Booking System (EventPass)

A full-stack **Event Ticket Booking System** built using Test-Driven Development (TDD), clean layered architecture, persistent SQLite storage via Prisma ORM, JWT authentication with role-based access control, and a responsive React + Tailwind CSS Single-Page Application.

---

## Problem Statement & Objectives

Event organizers need a reliable platform to publish events, manage ticket inventory, and prevent overselling, while customers need a simple interface to discover upcoming events, reserve seats, and cancel reservations before an event starts.

**Core Objectives:**
- Enforce strict domain business rules (unique event codes, whole-number ticket validation, no past-event bookings, price snapshots, and owner-only pre-start cancellations).
- Prevent overbooking and double seat-restoration under concurrent requests using atomic SQLite transactions.
- Separate Customer and Admin capabilities behind JWT authentication and server-side role authorization.
- Demonstrate disciplined Red-Green-Refactor TDD, automated testing, transparent AI co-authorship, and complete API/system documentation.

---

## Main Features & User Roles

### Customer Role (`CUSTOMER`)
- Register an account (`POST /api/auth/register`) and sign in (`POST /api/auth/login`).
- Browse all upcoming events sorted chronologically (`GET /api/events`).
- Search and filter events by name, venue, category, date range, and price range (`GET /api/events/search`).
- Book tickets with live total-price calculation (`POST /api/events/:id/book`); booking is disabled automatically for sold-out or started events.
- View personal reservation history (`GET /api/bookings/me`) and cancel eligible confirmed bookings before the event starts (`POST /api/bookings/:id/cancel`), restoring seats to availability.

### Admin Role (`ADMIN`)
- Includes all Customer capabilities plus a protected `/admin` Event Management dashboard:
  - Create new events with unique `eventCode` validation (`POST /api/events`).
  - Edit existing event details (`PUT /api/events/:id`).
  - Add seats to existing events (`POST /api/events/:id/add-seats`).
  - Delete events without existing bookings (`DELETE /api/events/:id`); events with booking history are protected (`409 Conflict`).

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Backend API** | Node.js (v24 LTS), TypeScript, Express 5, Zod, `helmet`, `cors` |
| **Authentication** | JSON Web Tokens (`jsonwebtoken`), `bcryptjs` |
| **Database & ORM** | Prisma ORM (`v6.19.3`), SQLite (`dev.db`, `test.db` local dev/tests) + PostgreSQL (`prisma/postgresql/` production) |
| **Frontend SPA** | React 19, TypeScript, Vite, Tailwind CSS, React Router, HTML5, CSS3 |
| **Automated Testing** | Vitest, Supertest, React Testing Library, `@vitest/coverage-v8` |
| **Manual API Client** | Bruno (`bruno/` collection — manual complement, never a replacement for TDD tests) |

---

## System Architecture

```mermaid
flowchart LR
    User["User Browser (Customer / Admin)"] -->|"UI Interactions"| SPA["React + Tailwind SPA (Vite)"]
    SPA -->|"REST JSON + Bearer JWT"| API["Express REST API Server"]

    subgraph Backend["Backend Layered Architecture (Node.js + TypeScript)"]
        API --> MW["Middleware (CORS, Helmet, JWT Auth, Role Guard, Zod)"]
        MW --> CTRL["Controllers (HTTP Mapping)"]
        CTRL --> SVC["Services (Business Rules & Transactions)"]
        SVC --> REPO["Prisma Client"]
    end

    REPO -->|"SQL Queries & ACID Transactions"| DB[("SQLite Persistent Database")]
```

- **Layered Separation:** Routes -> Validation/Auth/Role Middleware -> Thin Controllers -> Services -> Prisma ORM.
- **Atomicity & Concurrency:** Booking (`POST /api/events/:id/book`) and cancellation (`POST /api/bookings/:id/cancel`) execute inside `prisma.$transaction` with conditional `updateMany` guards and bounded SQLite contention retry (`withTransactionRetry`).
- Full details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

---

## Database Design Overview

Three relational tables managed via Prisma migrations ([backend/prisma/schema.prisma](backend/prisma/schema.prisma)) with SQLite `CHECK` constraints, foreign keys (`ON DELETE RESTRICT`), and query indexes:
- **`users`**: `id`, `name`, `email` (unique), `password_hash`, `role` (`CUSTOMER` | `ADMIN`), timestamps.
- **`events`**: `id`, `event_code` (unique), `name`, `venue`, `category`, `date_time`, `ticket_price` (`>= 0`), `seats_available` (`>= 0`), timestamps.
- **`bookings`**: `id`, `user_id` (FK), `event_id` (FK), `tickets` (`>= 1`), `total_price` (price snapshot `>= 0`), `status` (`confirmed` | `cancelled`), `booked_at`, `cancelled_at`.
- Full schema & ER diagram: [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md)

---

## Project Folder Structure

```text
event-ticket-booking-system/
├── README.md
├── package.json                     # Root convenience scripts (build, dev, test, test:coverage)
├── backend/
│   ├── prisma/                      # SQLite schema.prisma + migrations/, postgresql/ schema + migrations/, seed.ts
│   ├── src/
│   │   ├── app.ts / server.ts       # Express app factory separated from TCP listen
│   │   ├── config/                  # Zod env config & Prisma client
│   │   ├── middleware/              # auth, role, validate, and error handlers
│   │   ├── modules/                 # auth/, events/, bookings/ (routes, controller, service, schema)
│   │   └── utils/                   # AppError, JWT helpers, shared param validation
│   └── tests/                       # unit/, integration/, setup.ts, coverage reports/
├── frontend/
│   └── src/
│       ├── api/                     # Centralized fetch client & typed API wrappers
│       ├── components/              # Navbar, ProtectedRoute, EventCard, SearchBar, Modals, ConfirmDialog
│       ├── context/                 # AuthContext (JWT session state & expiry handling)
│       ├── pages/                   # LoginPage, RegisterPage, EventsDashboardPage, MyBookingsPage, AdminEventsPage
│       ├── utils/                   # Formatters & centralized authStorage
│       └── tests/                   # Vitest + React Testing Library component & API client tests
├── bruno/                           # Bruno API collection (5 folders, 26 requests, local env)
├── docs/                            # Requirements, Architecture, DB, API, Testing, Roadmap, Test Report
├── screenshots/                     # Real application screenshots
└── prompts/                         # Raw, unedited Antigravity AI session logs (.jsonl)
```

---

## Local Development (SQLite)

Local development and automated unit/integration tests use file-based SQLite so no local PostgreSQL installation is required.

### Prerequisites
- **Node.js** (v20+ LTS or v24 LTS recommended) and **npm**

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Local Environment Variables
Create local `.env` files from the provided templates (`.env` files are gitignored — never commit secrets):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Update `backend/.env` with your local SQLite settings:
```env
NODE_ENV="development"
PORT=4000
DATABASE_URL="file:./dev.db"
JWT_SECRET="replace-with-a-strong-random-local-secret"
JWT_EXPIRES_IN="24h"
CORS_ORIGIN="http://localhost:5173"

# Local seed credentials (required only when running db:seed:sqlite)
SEED_ADMIN_EMAIL="admin@example.com"
SEED_ADMIN_PASSWORD="<choose-local-admin-password>"
SEED_CUSTOMER_EMAIL="customer@example.com"
SEED_CUSTOMER_PASSWORD="<choose-local-customer-password>"
```

Verify `frontend/.env`:
```env
VITE_API_BASE_URL="http://localhost:4000/api"
```

### 3. Generate SQLite Client, Apply Migrations & Seed Sample Data
```bash
npm --prefix backend run db:generate:sqlite
npm --prefix backend run db:migrate:sqlite
npm --prefix backend run db:seed:sqlite
```
`seed.ts` runs idempotently (`upsert`), creating one `ADMIN` account, one `CUSTOMER` account (using hashed passwords from `backend/.env` without overwriting existing passwords on repeat runs), and 4 sample upcoming events.

### 4. Start Backend and Frontend Together
Open two terminals from the repository root:

```bash
# Terminal 1 — Generates SQLite Prisma client and starts Backend API (http://localhost:4000)
npm run dev:backend

# Terminal 2 — Starts Frontend SPA (http://localhost:5173)
npm run dev:frontend
```

Then visit `http://localhost:5173` in your browser.

---

## Production Deployment (Vercel + Render + PostgreSQL)

Production uses `backend/prisma/postgresql/schema.prisma` with its separate PostgreSQL migration history (`backend/prisma/postgresql/migrations/`), keeping SQLite development and tests isolated from production.

### 1. Create a Neon or Supabase PostgreSQL Database
- Provision a free PostgreSQL database in **Neon** or **Supabase**.
- **Connection URL note (Prisma 6.19.3):** `prisma migrate deploy` requires advisory locks that are unsupported in PgBouncer transaction-pooling mode (such as Supabase port `6543`). Use the **direct PostgreSQL URL** (Neon direct host without `-pooler`, or Supabase Direct / Session pooler URI on port `5432`) with `?sslmode=require` as `DATABASE_URL`.

### 2. Deploy Backend on Render (Free Web Service)
Create a new **Web Service** in Render pointing to this repository:
- **Root Directory:** `backend`
- **Build Command:**
  ```bash
  npm ci --include=dev && npm run db:generate:postgres && npm run build
  ```
  *(`--include=dev` installs `prisma`, `typescript`, and `tsx` even when `NODE_ENV=production`; `build` generates the PostgreSQL Prisma client and compiles `dist/` without touching SQLite.)*
- **Start Command:**
  ```bash
  npm run db:migrate:postgres && npm run start
  ```
- **Health Check Path:** `/api/health`

Configure these **Render Environment Variables** (never commit secrets):

| Variable | Description |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | Supplied automatically by Render (respected by `backend/src/server.ts`) |
| `DATABASE_URL` | Hosted Neon/Supabase PostgreSQL direct/session connection string |
| `JWT_SECRET` | Strong random secret (e.g., `openssl rand -hex 32`) |
| `JWT_EXPIRES_IN` | `24h` |
| `CORS_ORIGIN` | Exact deployed Vercel origin (e.g., `https://your-app.vercel.app`, no trailing `/`; comma-separated supported) |
| `SEED_ADMIN_EMAIL` | Production admin email *(set when seeding)* |
| `SEED_ADMIN_PASSWORD` | Strong production admin password *(set when seeding)* |
| `SEED_CUSTOMER_EMAIL` | Optional demo customer email *(set when seeding)* |
| `SEED_CUSTOMER_PASSWORD` | Strong demo customer password *(set when seeding)* |

### 3. Seed the Production PostgreSQL Database (Optional / First Boot)
After the first Render deploy applies migrations, open **Render Shell** (in `backend/`) and run:
```bash
npm run db:seed:postgres
```
`seed.ts` uses the PostgreSQL-generated `@prisma/client` and reads `SEED_*` from Render's environment variables. You may clear the seed passwords afterward once accounts exist.

### 4. Deploy Frontend on Vercel
Import the repository into **Vercel**:
- **Framework Preset:** `Vite`
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Routing:** Configured via `frontend/vercel.json` so direct loads/refreshes on `/`, `/login`, `/register`, `/bookings`, and `/admin` rewrite to `/index.html`.
- **Environment Variable:**
  - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com/api`

### 5. Configure CORS & Verify Production
1. After Vercel deploys, copy its exact `https://...vercel.app` URL into Render's `CORS_ORIGIN` environment variable and redeploy Render.
2. Verify `https://<your-render-service>.onrender.com/api/health` returns `{"status":"ok"}`.
3. Open your Vercel app URL, verify `/login` and `/bookings` survive browser refresh, register/login, search events (case-insensitive on PostgreSQL), book tickets, and cancel a booking.

---

## PostgreSQL Integration Testing

Existing `npm test` runs exclusively against SQLite (`backend/prisma/test.db`) and does not require PostgreSQL. To run the separate PostgreSQL integration suite (`npm --prefix backend run test:postgres`), `backend/tests/setup.postgres.ts` enforces strict safety guards before running migrations, instantiating `PrismaClient`, or clearing tables:

- **`TEST_DATABASE_URL` is mandatory:** There is **no fallback** to `DATABASE_URL`; tests reject missing or malformed URLs without printing connection strings or secrets.
- **Local PostgreSQL test hosts by default:** Only `localhost`, `127.0.0.1`, and `::1` are permitted by default.
- **Explicit opt-in for remote test databases:** Remote PostgreSQL URLs are rejected unless `ALLOW_REMOTE_TEST_DATABASE_URL=true` is set explicitly.
- **Test database naming rule for remote URLs:** Even with `ALLOW_REMOTE_TEST_DATABASE_URL=true`, the remote database name must end in `_test` or `_testing` (e.g., `event_booking_test`).
- **Production URL isolation:** `TEST_DATABASE_URL` must never match `DATABASE_URL` or its normalized host/database combination (including pooled `-pooler.` vs direct host variants).
- **Blocked in production mode:** PostgreSQL integration tests refuse to run whenever `NODE_ENV=production` (regardless of case or surrounding whitespace).

```bash
# Example 1: Local Docker PostgreSQL test instance (using placeholder credentials)
docker run --name etbs-pg-test \
  -e POSTGRES_USER="<pg_test_user>" \
  -e POSTGRES_PASSWORD="<pg_test_password>" \
  -e POSTGRES_DB="event_booking_test" \
  -p 5433:5432 -d postgres:16

# Generate PostgreSQL client and run PostgreSQL integration tests against local TEST_DATABASE_URL
cd backend
TEST_DATABASE_URL="postgresql://<pg_test_user>:<pg_test_password>@localhost:5433/event_booking_test" npm run test:postgres

# Example 2: Opt-in remote dedicated test branch database (must end in _test or _testing)
ALLOW_REMOTE_TEST_DATABASE_URL=true \
TEST_DATABASE_URL="postgresql://<pg_test_user>:<pg_test_password>@<remote-pg-host>:5432/event_booking_test?sslmode=require" \
npm run test:postgres

# Restore local SQLite Prisma client afterward when switching back to SQLite development
npm run db:generate:sqlite
```

---

## Automated Tests & Coverage Results

All business rules and UI behaviors are verified automatically via **Vitest**, **Supertest**, and **React Testing Library**:

```bash
# Run both backend and frontend test suites
npm test

# Run backend tests with v8 coverage report (HTML & JSON in backend/tests/reports/coverage/)
npm run test:coverage

# Typechecks and production build
npm --prefix backend run typecheck
npm --prefix frontend run typecheck
npm run build
```

### Recorded Verification Summary
- **Backend Automated Suite (SQLite + Safety Unit Tests):** **15 test files passed, 95 tests passed** (0 skipped; includes 8 PostgreSQL integration-test safety unit tests)
  - **Recorded Coverage (earlier 14-file, 87-test SQLite run):** **Statements:** `96.96%` | **Branches:** `91.32%` | **Functions:** `98.91%` | **Lines:** `97.18%`
- **Live PostgreSQL Integration Suite:** Not yet executed against a live PostgreSQL database.
- **Frontend Automated Suite:** **5 test files passed, 16 tests passed** (0 skipped)
- **Typechecks & Production Build:** Both `tsc --noEmit` checks (SQLite & PostgreSQL generated clients) and `npm run build` passed with 0 errors.
- Full breakdown: [docs/TEST_REPORT.md](docs/TEST_REPORT.md)

---

## Bruno API Collection (Manual Verification)

The `bruno/` folder provides a version-controlled collection of **26 requests** across `Authentication`, `Admin Operations`, `Events`, `Event Search`, and `Bookings` using `baseUrl = http://localhost:4000/api` and runtime `bru.setVar` token/ID capture (with `vars:secret` so passwords and JWTs are never committed).

- **Verified via `@usebruno/cli` (v4.4.0):** 26/26 requests passed, 58/58 assertions passed.
- Import and execution instructions: [bruno/README.md](bruno/README.md)

---

## Important API Endpoints

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register a `CUSTOMER` account and issue JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user and issue JWT |
| `GET` | `/api/events` | Protected | List all upcoming events |
| `GET` | `/api/events/search` | Protected | Filter by `name`, `venue`, `category`, dates, price range |
| `POST` | `/api/events` | Admin only | Create a new event (unique `eventCode`) |
| `PUT` | `/api/events/:id` | Admin only | Update event details |
| `DELETE` | `/api/events/:id` | Admin only | Delete event without existing bookings |
| `POST` | `/api/events/:id/add-seats` | Admin only | Add whole-number seats to an event |
| `POST` | `/api/events/:id/book` | Protected | Book tickets atomically (`totalPrice` snapshot) |
| `GET` | `/api/bookings/me` | Protected | View logged-in user's bookings |
| `POST` | `/api/bookings/:id/cancel` | Owner only | Cancel pre-start booking and restore seats |

Full request/response contracts: [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md)

---

## Screenshots

### Customer Experience

| Login Page | Registration Page |
|---|---|
| ![Customer Login Page](screenshots/01-customer-login.png) | ![Customer Registration Page](screenshots/02-customer-register.png) |

| Upcoming Events Dashboard | Event Search & Filtering |
|---|---|
| ![Upcoming Events Dashboard](screenshots/03-events-dashboard.png) | ![Event Search and Filtering](screenshots/04-event-search-filter.png) |

| Ticket Booking Modal | My Bookings |
|---|---|
| ![Ticket Booking Modal](screenshots/05-booking-modal.png) | ![My Bookings Page](screenshots/06-my-bookings.png) |

| Booking Cancellation Confirmation |
|---|
| ![Booking Cancelled](screenshots/07-booking-cancelled.png) |

### Admin Experience

| Admin Event Dashboard | Create / Edit Event Modal |
|---|---|
| ![Admin Dashboard](screenshots/08-admin-dashboard.png) | ![Admin Create Event Modal](screenshots/09-admin-create-event.png) |

| Updated Availability After Adding Seats |
|---|
| ![Updated Seats After Adding Inventory](screenshots/10-admin-updated-seats.png) |

---

## Known Limitations

- **Token Storage Trade-off:** The React SPA stores the JWT in `localStorage` (`frontend/src/utils/authStorage.ts`) for straightforward cross-port Bearer requests; production deployments requiring stronger XSS isolation could move tokens to `HttpOnly` `Secure` cookies.
- **No Refresh Token Flow:** Access tokens expire after `JWT_EXPIRES_IN` (default `24h`), at which point the SPA clears the session and prompts the user to sign in again.
- **Dual-Database Architecture:** Local development and the core automated suite use file-based SQLite (`backend/prisma/schema.prisma`), while production deployments target PostgreSQL (`backend/prisma/postgresql/schema.prisma`) with separate migration histories. Note that `npm --prefix backend run build` generates the PostgreSQL Prisma client for production compilation, so local dev (`npm run dev:backend`) and SQLite tests (`npm test`) automatically regenerate the SQLite client first.
- **Event Deletion Policy:** Events with existing booking records (confirmed or cancelled) cannot be deleted (`409 Conflict`) in order to preserve historical booking integrity.

---

## My AI Usage

### AI Tools Used
- **Google Antigravity** (AI coding assistant running inside the IDE) was used as a pair-programming and planning assistant across all development phases.

### How AI Was Used
1. **Requirements Analysis & Project Planning:** Assisted in extracting and organizing every requirement from the assessment PDF into structured documentation (`docs/REQUIREMENTS.md`, `docs/DEVELOPMENT_ROADMAP.md`) after manual review of gaps and constraints.
2. **Architecture & Database Design:** Helped compare permitted tech stacks, draft the layered Express + Prisma + React architecture (`docs/ARCHITECTURE.md`), and define the SQLite relational schema, indexes, and `CHECK` constraints (`docs/DATABASE_DESIGN.md`).
3. **TDD Implementation Assistance:** Helped structure Red-Green-Refactor test suites (`Vitest`, `Supertest`, `React Testing Library`) ahead of implementation across database constraints, authentication, event management, bookings, and UI components.
4. **Backend & Frontend Development Assistance:** Accelerated boilerplate creation for Zod schemas, Prisma queries, Express middleware, React pages, and Tailwind CSS layouts while keeping business rules strictly in the service layer.
5. **Debugging & Refactoring:** Helped diagnose real issues surfaced during verification—such as Express 5's read-only `req.query` behavior, SQLite parallel test isolation (`fileParallelism: false`) and `SQLITE_BUSY` retry handling, empty search query string coercion, Bruno `vars:secret` comma syntax, `getJwtSecret` live env resolution, and extracting shared validation/error helpers (`positiveIntIdParamsSchema`, `getErrorMessage`).
6. **Test Generation & Edge-Case Analysis:** Assisted in auditing branch coverage (`92.55%`) and adding edge-case tests for concurrent bookings/cancellations, transaction rollback, free events, exact remaining-seat booking, date-only search boundaries, and expired JWT handling.
7. **Documentation Assistance:** Helped draft and cross-check technical documentation, API specifications, Bruno collection docs, and this README.

### Verification, Ownership & Reflection
- **Developer Review & Validation:** Every AI-suggested file, schema, migration, test assertion, and UI flow was reviewed, executed, and validated against automated tests, TypeScript typechecking, production builds, `@usebruno/cli` runs, and live browser testing. AI did not independently verify or push changes; all Git staging, commits, and pushes were performed manually with transparent `Co-authored-by` trailers, and raw session logs are preserved in [prompts/](prompts/README.md).
- **Reflection on Workflow:** Using Google Antigravity within a strict TDD and phased-handoff workflow sped up boilerplate, edge-case brainstorming, and refactoring while keeping architecture decisions, security boundaries (no committed secrets/credentials), and final verification firmly under developer control.
