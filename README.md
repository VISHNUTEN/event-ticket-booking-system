# Event Ticket Booking System

A full-stack Event Ticket Booking System built following Test-Driven Development (TDD) and clean architecture principles.

> **Current Project Status:** Phase 1 (Project Setup) complete. Planning docs, repository structure, toolchain configuration, Prisma SQLite setup, and Bruno collection scaffolding are in place. Backend and frontend features will be implemented in Phases 2–9.

---

## Technology Stack

- **Backend:** Node.js, TypeScript, Express, Zod, Prisma ORM, SQLite (file-based persistent database)
- **Authentication & Security:** JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, HTML5, CSS3
- **Automated Testing:** Vitest, Supertest, React Testing Library
- **Interactive API Client:** Bruno (`bruno/`) — manual API verification complementing automated TDD tests

---

## Project Structure

- `backend/` — Express + TypeScript REST API, Prisma schema, and automated unit/integration tests
- `frontend/` — React + TypeScript + Tailwind CSS SPA
- `bruno/` — Version-controlled Bruno API collection and `local` environment
- `docs/` — Requirements, architecture, database design, API specification, testing strategy, and roadmap
- `screenshots/` — Application screenshots (to be added in Phase 10)
- `prompts/` — Raw AI chat history logs (to be added in Phase 10)

---

## Local Setup (Current Phase 1)

### Prerequisites
- Node.js (LTS v24+ recommended) and npm

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy the example environment files and fill in local values (never commit `.env` files):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

### 3. Verify Toolchains
```bash
npm run prisma:validate
npm run build
```

---

## Documentation

- [Requirements](docs/REQUIREMENTS.md)
- [Architecture & Technology Selection](docs/ARCHITECTURE.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [API Specification](docs/API_SPECIFICATION.md)
- [Testing Strategy](docs/TESTING_STRATEGY.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
