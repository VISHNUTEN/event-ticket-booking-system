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
| **Database & ORM** | Prisma ORM (`v6.19.3`), persistent file-based SQLite (`dev.db`, `test.db`) |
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
│   ├── prisma/                      # schema.prisma, SQLite migrations/, and seed.ts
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

## Local Installation & Setup

### Prerequisites
- **Node.js** (v20+ LTS or v24 LTS recommended) and **npm**

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Create local `.env` files from the provided templates (`.env` files are gitignored — never commit secrets):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Update `backend/.env` with your local values:
```env
PORT=4000
DATABASE_URL="file:./dev.db"
JWT_SECRET="replace-with-a-strong-random-local-secret"
JWT_EXPIRES_IN="24h"
CORS_ORIGIN="http://localhost:5173"

# Local seed credentials (required only when running prisma:seed)
SEED_ADMIN_EMAIL="admin@example.com"
SEED_ADMIN_PASSWORD="<choose-local-admin-password>"
SEED_CUSTOMER_EMAIL="customer@example.com"
SEED_CUSTOMER_PASSWORD="<choose-local-customer-password>"
```

Verify `frontend/.env`:
```env
VITE_API_BASE_URL="http://localhost:4000/api"
```

### 3. Apply Database Migrations & Seed Sample Data
```bash
npm --prefix backend run prisma:migrate
npm --prefix backend run prisma:seed
```
`seed.ts` runs idempotently (`upsert`), creating one `ADMIN` account, one `CUSTOMER` account (using hashed passwords from `backend/.env`), and 4 sample upcoming events.

### 4. Start Backend and Frontend Together
Open two terminals from the repository root:

```bash
# Terminal 1 — Backend API (http://localhost:4000)
npm run dev:backend

# Terminal 2 — Frontend SPA (http://localhost:5173)
npm run dev:frontend
```

Then visit `http://localhost:5173` in your browser.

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
- **Backend Automated Suite:** **14 test files passed, 86 tests passed** (0 skipped)
  - **Statements:** `97.45%` | **Branches:** `92.55%` | **Functions:** `98.87%` | **Lines:** `97.68%`
- **Frontend Automated Suite:** **5 test files passed, 15 tests passed** (0 skipped)
- **Typechecks & Production Build:** Both `tsc --noEmit` checks and `npm run build` passed with 0 errors.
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
- **Single-Node SQLite:** File-based SQLite (`dev.db`) is ideal for local evaluation with zero external setup, and uses bounded retry on `SQLITE_BUSY`; high-throughput multi-instance deployments should switch Prisma's provider to PostgreSQL.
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
