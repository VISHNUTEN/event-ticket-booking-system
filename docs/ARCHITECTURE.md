# Architecture & Technology Selection — Event Ticket Booking System

This document covers **Technology Selection (Step 2)**, **System Architecture (Step 3)**, and **Repository Structure (Step 7)**.

---

## 1. Technology Stack Evaluation & Recommendation

### 1.1 Permitted Options (from Assessment PDF)
- **Backend API:** Node.js/TypeScript (Express or NestJS), Python (Django or FastAPI), or Ruby (Rails).
- **Database:** Persistent database such as PostgreSQL, MongoDB, or SQLite (in-memory databases are not allowed).
- **Frontend SPA:** Mandatory **HTML5, CSS3, Tailwind CSS, and React**.

### 1.2 Backend & Database Stack Comparison

| Criteria | Node.js + TypeScript + Express + Prisma + SQLite | Node.js + TypeScript + NestJS + PostgreSQL | Python + FastAPI + SQLAlchemy + SQLite | Ruby on Rails + PostgreSQL |
|---|---|---|---|---|
| **Development Speed (33-hr deadline)** | **Very High** — minimal boilerplate, fast iteration | Medium — heavier module/decorator/DI setup | High — fast, concise route definitions | High — fast scaffolding, but steeper learning curve if unfamiliar |
| **Ease of Understanding & Explaining** | **Excellent** — explicit `routes -> controllers -> services -> prisma` flow | Moderate — framework abstractions & decorators obscure flow | Good — clean, but introduces Python alongside TS/React | Moderate — "convention over configuration" hides internals |
| **Frontend/Backend Compatibility** | **Seamless** — TypeScript across backend, frontend, and tests | Seamless — TypeScript everywhere | Good — requires separate Python & Node environments | Moderate — requires separate Ruby & Node environments |
| **Ease of Local Setup (Reviewer/User)** | **Zero-config DB** — SQLite file DB created via `prisma migrate`; no external DB server needed | Requires local/Docker PostgreSQL service | Zero-config DB with SQLite, but requires Python venv + Node | Requires Ruby, Bundler, PostgreSQL, and Node |
| **Ease of TDD & Automated Testing** | **Excellent** — `Vitest` + `Supertest` run in milliseconds | Good — Jest + Nest testing module | Excellent — Pytest + TestClient | Good — RSpec |
| **SOLID & Maintainability** | **High** — clean layered modules + dependency injection by constructor/factory | Very High — enforced DI modules | High — dependency injection via `Depends` | High — MVC + service objects |

### 1.3 Recommended Technology Stack

| Layer | Selected Technology | Why It Was Selected |
|---|---|---|
| **Backend Runtime & Language** | **Node.js (LTS) + TypeScript** | Same language as the React frontend; strong static typing catches DTO/API contract bugs early; easy to read and explain in interviews. |
| **Backend Framework** | **Express.js** | Lightweight, explicit, and industry-standard. Keeps routing, middleware (`auth`, `admin`, `errorHandler`), controllers, and services transparent without magic. |
| **Validation** | **Zod** | Declarative request schema validation for bodies and query parameters with TypeScript type inference and clear field-level error messages. |
| **ORM & Database** | **Prisma ORM + SQLite (file-based)** | Persistent relational file database (`dev.db`) that requires zero external DB installation for reviewers, supports strict foreign keys, unique constraints, and ACID `$transaction` blocks, and can switch to PostgreSQL via a one-line provider/URL change if deployed to cloud hosting. |
| **Authentication & Security** | **JWT (`jsonwebtoken`) + `bcryptjs` + `helmet` + `cors`** | Stateless Bearer tokens as specified in the PDF, strong password hashing, and standard HTTP security headers. |
| **Frontend Framework** | **React 18 + TypeScript + Vite** | Mandatory React SPA with fast Vite dev server, clean component structure, and type-safe API client wrappers. |
| **Styling** | **Tailwind CSS + HTML5 + CSS3** | Mandatory Tailwind CSS for rapid, consistent, responsive UI design. |
| **Testing & Coverage** | **Vitest + Supertest + React Testing Library** | Fast unified automated test runner across backend and frontend, full HTTP integration testing with Supertest, and built-in test coverage/report generation for TDD. |
| **Interactive API Client** | **Bruno** | Git-friendly, plain-text (`.bru`) API collection committed to the repository for interactive manual exploration, smoke testing, and endpoint documentation. *Complements — never replaces — automated Vitest/Supertest TDD tests.* |

---

## 2. System Architecture

### 2.1 High-Level Architecture Diagram

```mermaid
flowchart LR
    User["User Browser (Customer / Admin)"] -->|"HTTPS / UI Interactions"| SPA["React + Tailwind SPA (Vite)"]
    SPA -->|"REST JSON + Authorization: Bearer JWT"| API["Express REST API Server"]

    subgraph Backend["Backend Layered Architecture (Node.js + TypeScript)"]
        API --> MW["Middleware Layer (CORS, Auth JWT, Role Guard, Zod Validation)"]
        MW --> CTRL["Controller Layer (HTTP Request / Response Mapping)"]
        CTRL --> SVC["Service Layer (Business Rules & SOLID Logic)"]
        SVC --> REPO["Prisma Client (Data Access & ACID Transactions)"]
    end

    REPO -->|"SQL Queries & Transactions"| DB[("SQLite Persistent Database")]
```

### 2.2 Communication & Core Workflows

1. **Frontend-to-Backend Communication:**
   - The React SPA communicates with the Express backend over RESTful JSON endpoints under `/api/*`.
   - A centralized frontend API client attaches `Authorization: Bearer <jwt>` to all protected requests and normalizes HTTP error responses (`400`, `401`, `403`, `404`, `409`) into user-friendly alerts.

2. **Backend-to-Database Communication:**
   - Express controllers delegate all domain rules to pure/injectable **Service classes** (`AuthService`, `EventService`, `BookingService`), following SOLID principles (Single Responsibility and Dependency Inversion).
   - Services talk to SQLite through **Prisma Client**.
   - Multi-step operations that change seat counts (booking and cancellation) run inside `prisma.$transaction(...)` so either all writes succeed or none do.

3. **How Authentication & Authorization Work:**
   - **Registration (`POST /api/auth/register`):** Validates input, checks email uniqueness, hashes the password with `bcryptjs`, stores the user with role `CUSTOMER`, and returns user summary + JWT (or confirmation).
   - **Login (`POST /api/auth/login`):** Verifies password hash against stored hash; signs a JWT containing `{ userId, email, role }` with an expiration time (`JWT_EXPIRES_IN`).
   - **Route Protection:**
     - `authenticate` middleware verifies the Bearer JWT and attaches `req.user` (`id`, `email`, `role`). Missing/invalid/expired tokens return `401 Unauthorized`.
     - `requireAdmin` middleware checks `req.user.role === 'ADMIN'`. Non-admins receive `403 Forbidden`.
   - **Ownership Check:** In `BookingService.cancelBooking`, the service verifies `booking.userId === req.user.id` before allowing cancellation (`403 Forbidden` otherwise).

4. **How Event Booking & Seat Availability Work:**
   - Inside a database transaction:
     1. Fetch event by ID (`404` if missing).
     2. Validate `tickets` is an integer `>= 1` (`400` if invalid).
     3. Validate `event.dateTime > now` (`400` if event already started/passed).
     4. Execute an **atomic conditional update** on the event:
        - Decrement `seatsAvailable` by `tickets` **only where** `id = eventId AND seatsAvailable >= tickets`.
        - If 0 rows are updated, reject with `409 Conflict` / `400 Bad Request` ("Not enough seats available"), guaranteeing zero overselling under concurrent requests.
     5. Snapshot `totalPrice = event.ticketPrice * tickets` and create the `Booking` row with `status = 'confirmed'` and `bookedAt = now`.

5. **How Cancellation Restores Available Seats:**
   - Inside a database transaction:
     1. Fetch booking together with its event (`404` if missing).
     2. Verify `booking.userId === currentUser.id` (`403` if another user).
     3. Verify `booking.status !== 'cancelled'` (`409` or `400` if already cancelled — prevents double cancellation).
     4. Verify `booking.event.dateTime > now` (`400` if event has already started).
     5. Update `booking.status = 'cancelled'` and atomically increment `event.seatsAvailable` by `booking.tickets`.

---

## 3. Interactive API Client Design (Bruno)

Bruno is included as our version-controlled, offline-first API client (`bruno/`) to inspect live requests, demonstrate endpoints, and verify manual API workflows.

> **TDD Boundary (Important):**
> - **Vitest + Supertest** remain the **primary automated test suite** driving our Red-Green-Refactor TDD workflow.
> - **Bruno** is a **manual / interactive verification and documentation tool**; it does **not** replace automated unit or integration tests.

### 3.1 Collection Organization & Folder Structure
Requests in `bruno/` are organized into five required folders, covering both **successful (happy-path)** and **unsuccessful (error/edge-case)** scenarios, each with example JSON request bodies, expected response documentation (`docs` blocks), and status assertions:

1. **`Authentication/`**
   - Register Customer (Success - `201`)
   - Register Customer (Duplicate Email - `409` / Invalid Input - `400`)
   - Login Customer (Success - `200`, captures runtime `customerToken`)
   - Login Admin (Success - `200`, captures runtime `adminToken`)
   - Login Invalid Credentials (`401`)
2. **`Events/`**
   - List Upcoming Events (Success - `200`)
   - List Upcoming Events (Unauthorized without token - `401`)
3. **`Event Search/`**
   - Search by Name / Venue / Category (Success - `200`)
   - Search by Date Range & Price Range (Success - `200`)
   - Search Invalid Price/Date Range (`400`)
4. **`Bookings/`**
   - Book Tickets (Success - `201`, captures runtime `bookingId`)
   - Book Tickets (Invalid Ticket Count `0` / Float - `400`)
   - Book Tickets (Exceeds Available Seats - `400` / `409`)
   - Book Tickets (Past Event - `400`)
   - View My Bookings (Success - `200`)
   - Cancel My Booking (Success - `200`)
   - Cancel Already Cancelled Booking (`400` / `409`)
   - Cancel Another User's Booking (`403`)
5. **`Admin Operations/`**
   - Create Event (Success - `201`, captures runtime `eventId`)
   - Create Event (Duplicate `eventCode` - `409`)
   - Create Event as Customer (`403 Forbidden`)
   - Update Event (Success - `200`)
   - Add Seats to Event (Success - `200`)
   - Add Invalid Seats (`400`)
   - Delete Event (Success - `200`)
   - Delete Event with Existing Bookings (`409`)

### 3.2 Environments, Token Reuse & Secret Hygiene
- **Local Development Environment (`bruno/environments/local.bru`):**
  - Defines `baseUrl: http://localhost:4000/api` so all requests target `{{baseUrl}}/...`.
  - Initializes non-secret runtime placeholder variables (`customerToken`, `adminToken`, `eventId`, `bookingId`) as empty strings (`""`) or leaves them unset until populated at runtime.
- **JWT Capture & Reuse:**
  - `post-response` scripts in login requests extract the returned JWT into Bruno's **in-memory runtime variables** (`bru.setVar("customerToken", res.body.token)` and `bru.setVar("adminToken", res.body.token)`), and protected requests reference `Authorization: Bearer {{customerToken}}` or `{{adminToken}}`.
  - Similarly, `Create Event` and `Book Tickets` post-response scripts capture `eventId` and `bookingId` with `bru.setVar(...)` for downstream requests.
  - Using runtime `bru.setVar` keeps tokens in memory for the active session without writing real JWTs back into tracked `.bru` files.
- **Security Policy (Never Commit Secrets):**
  - **Never** commit real passwords, `JWT_SECRET`, or live JWT tokens in `bruno/`.
  - Local test credentials for Bruno are kept in a gitignored `.env` / Bruno secret variables or entered via local prompt/environment override at run time (with only safe example placeholders documented in `bruno/README.md`).

### 3.3 How to Import & Run the Bruno Collection
- **Bruno Desktop App:** Click **Open Collection** -> select the repository's `bruno/` folder -> choose the **`local`** environment from the top-right dropdown -> run `Authentication` login first to populate runtime tokens, then run any folder or individual request.
- **Bruno CLI (Optional):** From the `bruno/` directory, run `npx @usebruno/cli run --env local` against a running local backend server.

---

## 4. Proposed GitHub Repository Structure

The repository is organized cleanly so any developer or reviewer can immediately locate documentation, Bruno API collections, backend layers, frontend pages, test reports, screenshots, and AI prompt logs.

```text
event-ticket-booking-system/
├── README.md                        # Project overview, setup steps, screenshots, and "My AI Usage"
├── .gitignore                       # Ignores node_modules, .env, build artifacts, test DB files, Bruno local secrets
├── bruno/                           # Git-tracked Bruno API collection (manual/interactive testing)
│   ├── bruno.json                   # Bruno collection manifest
│   ├── README.md                    # How to import, configure local secrets, and run the collection
│   ├── environments/
│   │   └── local.bru                # Local dev environment (baseUrl = http://localhost:4000/api; no secrets)
│   ├── Authentication/              # Register & Login requests (happy path + error cases)
│   ├── Events/                      # Protected upcoming event listing requests
│   ├── Event Search/                # Search & filter requests (name, venue, category, dates, prices)
│   ├── Bookings/                    # Book tickets, My Bookings, Cancel booking (happy + error cases)
│   └── Admin Operations/            # Admin-only create, update, add-seats, delete (happy + 403/409 cases)
├── docs/                            # Planning & architecture documentation
│   ├── REQUIREMENTS.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   ├── API_SPECIFICATION.md
│   ├── TESTING_STRATEGY.md
│   └── DEVELOPMENT_ROADMAP.md
├── screenshots/                     # Application screenshots referenced by README.md
│   ├── login-register.png
│   ├── events-dashboard.png
│   ├── booking-modal.png
│   ├── my-bookings.png
│   └── admin-panel.png
├── prompts/                         # Unedited, raw AI chat exports/logs for every session
│   └── session-01.md (or .jsonl/.json)
├── backend/                         # Express + TypeScript + Prisma API
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── .env.example                 # Template env vars (PORT, DATABASE_URL, JWT_SECRET)
│   ├── prisma/
│   │   ├── schema.prisma            # Database schema (User, Event, Booking)
│   │   ├── migrations/              # Versioned SQL migrations
│   │   └── seed.ts                  # Seeds an initial Admin user and sample upcoming events
│   ├── src/
│   │   ├── app.ts                   # Express app setup (middleware, routes, error handler)
│   │   ├── server.ts                # HTTP server entry point
│   │   ├── config/
│   │   │   └── env.ts               # Validated environment configuration
│   │   ├── middleware/
│   │   │   ├── auth.middleware.ts   # JWT verification & req.user population
│   │   │   ├── role.middleware.ts   # Admin role authorization guard
│   │   │   ├── validate.middleware.ts # Zod validation helper
│   │   │   └── error.middleware.ts  # Centralized structured error responses
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   │   ├── auth.routes.ts
│   │   │   │   ├── auth.controller.ts
│   │   │   │   ├── auth.service.ts
│   │   │   │   └── auth.schema.ts
│   │   │   ├── events/
│   │   │   │   ├── events.routes.ts
│   │   │   │   ├── events.controller.ts
│   │   │   │   ├── events.service.ts
│   │   │   │   └── events.schema.ts
│   │   │   └── bookings/
│   │   │       ├── bookings.routes.ts
│   │   │       ├── bookings.controller.ts
│   │   │       ├── bookings.service.ts
│   │   │       └── bookings.schema.ts
│   │   └── utils/
│   │       ├── appError.ts          # Typed domain/HTTP error class
│   │       └── jwt.ts               # Sign & verify JWT helpers
│   └── tests/
│       ├── setup.ts                 # Test DB migration/reset helpers
│       ├── unit/                    # Pure service/business rule unit tests
│       ├── integration/             # Supertest API endpoint tests
│       └── reports/                 # Generated test report artifact
└── frontend/                        # React + TypeScript + Vite + Tailwind SPA
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── tailwind.config.js
    ├── index.html
    ├── .env.example                 # VITE_API_BASE_URL
    └── src/
        ├── main.tsx
        ├── App.tsx                  # Routes & layout wrapper
        ├── index.css                # Tailwind directives + base styles
        ├── api/
        │   ├── client.ts            # Fetch wrapper with JWT header & error handling
        │   ├── auth.api.ts
        │   ├── events.api.ts
        │   └── bookings.api.ts
        ├── context/
        │   └── AuthContext.tsx      # Logged-in user state, login/logout persistence
        ├── components/
        │   ├── Navbar.tsx
        │   ├── ProtectedRoute.tsx
        │   ├── EventCard.tsx
        │   ├── EventSearchBar.tsx
        │   ├── BookTicketsModal.tsx
        │   ├── AdminEventFormModal.tsx
        │   └── AddSeatsModal.tsx
        ├── pages/
        │   ├── LoginPage.tsx
        │   ├── RegisterPage.tsx
        │   ├── EventsDashboardPage.tsx
        │   ├── MyBookingsPage.tsx
        │   └── AdminEventsPage.tsx
        ├── types/
        │   └── index.ts             # Shared TypeScript interfaces (User, Event, Booking)
        └── tests/                   # Frontend component/UI tests (Vitest + RTL)
```
