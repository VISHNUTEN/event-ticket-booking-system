# Requirements Analysis — Event Ticket Booking System

This document captures every requirement extracted from [Event Ticket Booking System Incubyte Assessment.pdf](../Event%20Ticket%20Booking%20System%20Incubyte%20Assessment.pdf), organized into ten categories. No requirements have been omitted, and no application source code has been written yet.

---

## 1. Functional Requirements

### 1.1 User Management
- **FR-1.1:** New users must be able to register an account (`POST /api/auth/register`).
- **FR-1.2:** Registered users must be able to log in (`POST /api/auth/login`) and receive an authentication token.
- **FR-1.3:** The system must support two user roles:
  - **Customer (Standard User):** Can view upcoming events, search/filter events, book tickets, view their own bookings, and cancel their own eligible bookings.
  - **Admin:** Has all customer capabilities plus administrative actions to create events, update events, delete events, and add seats to events.

### 1.2 Event Management
- **FR-2.1:** Authenticated users must be able to view a list of all upcoming events (`GET /api/events`).
- **FR-2.2:** Authenticated users must be able to search and filter events by `name`, `venue`, `category`, `date range`, or `price range` (`GET /api/events/search`).
- **FR-2.3:** Admin users must be able to create a new event (`POST /api/events`).
- **FR-2.4:** Admin users must be able to update an existing event's details (`PUT /api/events/:id`).
- **FR-2.5:** Admin users must be able to delete an event (`DELETE /api/events/:id`).
- **FR-2.6:** Admin users must be able to add additional seats to an existing event (`POST /api/events/:id/add-seats`).
- **FR-2.7:** Each event must store and expose:
  - Unique ID
  - Event code
  - Name
  - Venue
  - Category (e.g., `concert`, `conference`, `sports`, `theatre`)
  - Date and time
  - Ticket price
  - Number of seats available

### 1.3 Ticket Booking & Cancellation
- **FR-3.1:** Authenticated users must be able to book one or more tickets for an upcoming event (`POST /api/events/:id/book`) by specifying the number of tickets (e.g., `{ "tickets": 2 }`).
- **FR-3.2:** A successful booking must decrease the event's `seatsAvailable` by the booked ticket count.
- **FR-3.3:** Authenticated users must be able to view a list of their own bookings (`GET /api/bookings/me`).
- **FR-3.4:** Authenticated users must be able to cancel a booking they created (`POST /api/bookings/:id/cancel`), provided the event has not started and the booking is not already cancelled.
- **FR-3.5:** Cancelling a booking must mark the booking as `cancelled` and return its tickets to the event's `seatsAvailable`.

---

## 2. Non-Functional Requirements

- **NFR-1 (Usability & UX):** The frontend SPA must be visually appealing, responsive across screen sizes (mobile, tablet, desktop), and provide clear user feedback (loading states, validation errors, disabled action states, confirmations).
- **NFR-2 (Security):** Passwords must be hashed securely (never stored in plaintext); protected routes must require valid tokens; role checks must prevent non-admins from accessing admin endpoints; users must not be able to view or cancel another user's bookings.
- **NFR-3 (Data Integrity & Consistency):** Seat counts, booking records, and total prices must remain accurate under validation failures, cancellations, and concurrent requests. Failed requests must never partially mutate seat counts.
- **NFR-4 (Maintainability & Clean Code):** Code must follow SOLID principles, clean coding practices, meaningful naming conventions, modular separation of concerns, and clear comments/documentation.
- **NFR-5 (Testability):** Backend business logic and API endpoints must be designed for automated Test-Driven Development (TDD) with high test coverage and deterministic execution.
- **NFR-6 (Portability & Local Setup):** Both backend and frontend must be straightforward to set up and run locally using clear, step-by-step instructions in `README.md`.

---

## 3. Backend Requirements

- **BR-API-1 (Architecture):** Build a robust RESTful backend API serving as the brain of the application.
- **BR-API-2 (Permitted Technology Stacks):** Choose one of:
  - Node.js / TypeScript (with Express or NestJS)
  - Python (with Django or FastAPI)
  - Ruby (with Rails)
- **BR-API-3 (Required Auth Endpoints):**
  - `POST /api/auth/register`
  - `POST /api/auth/login`
- **BR-API-4 (Required Protected Event Endpoints):**
  - `POST /api/events` (Admin only)
  - `GET /api/events` (Authenticated users)
  - `GET /api/events/search` (Authenticated users)
  - `PUT /api/events/:id` (Admin only)
  - `DELETE /api/events/:id` (Admin only)
- **BR-API-5 (Required Protected Booking & Seat Endpoints):**
  - `POST /api/events/:id/book` (Authenticated users)
  - `POST /api/events/:id/add-seats` (Admin only)
  - `GET /api/bookings/me` (Authenticated users)
  - `POST /api/bookings/:id/cancel` (Authenticated booking owner only)
- **BR-API-6 (Input Validation & Clear Errors):** Invalid inputs, business rule violations, unauthorized access, and duplicate event codes must be rejected with clear, structured HTTP error responses.

---

## 4. Frontend Requirements

- **FE-1 (Architecture):** Build a modern Single-Page Application (SPA) that interacts with the RESTful backend API.
- **FE-2 (Mandatory Technologies):** Must use **HTML5**, **CSS3**, **Tailwind CSS**, and **React**.
- **FE-3 (Auth Views):** Provide user registration and login forms with validation and error feedback.
- **FE-4 (Upcoming Events Dashboard):** Provide a dashboard/homepage displaying all upcoming events with key details (code, name, venue, category, date/time, price, available seats).
- **FE-5 (Search & Filter UI):** Provide UI controls to search and filter events by name, venue, category, date range, and price range.
- **FE-6 (Booking Flow):** Provide a **"Book"** button on each event allowing the user to select the number of tickets to book. The **"Book"** button must be **disabled** if the event is sold out (`seatsAvailable === 0`) or has already started.
- **FE-7 (My Bookings Page):** Provide a **"My Bookings"** page listing the logged-in user's bookings (including event info, tickets, total price, booking timestamp, status) with a **"Cancel"** button shown/enabled only on bookings that can still be cancelled (`confirmed` and event not yet started).
- **FE-8 (Admin Management UI):** Provide forms/UI accessible to Admin users to:
  - Add new events
  - Update existing events
  - Delete events
  - Add seats to events
- **FE-9 (Responsive & Appealing Design):** Clean layout, intuitive navigation, responsive Tailwind styling, and clear feedback states (empty states, error banners, confirmation messages).

---

## 5. Database Requirements

- **DB-1 (Persistence):** The backend must connect to a persistent database (e.g., PostgreSQL, MongoDB, or SQLite). An in-memory database is **not sufficient**.
- **DB-2 (Core Entities):** Must persist at minimum:
  - **Users:** Unique identifier, name, email (unique), password hash, role (`customer` / `admin`), timestamps.
  - **Events:** Unique ID, unique `eventCode`, `name`, `venue`, `category`, `dateTime` (event start date/time), `ticketPrice`, `seatsAvailable`, timestamps.
  - **Bookings:** Unique ID, reference to `user`, reference to `event`, `tickets` count, `totalPrice` (captured at booking time), `bookedAt` timestamp, `status` (`confirmed` or `cancelled`).
- **DB-3 (Integrity Constraints):** Must enforce uniqueness on `eventCode` and user `email`, foreign-key integrity between bookings, users, and events, and atomic/transactional updates for seat allocation and restoration.

---

## 6. Authentication and Authorization

- **AUTH-1:** Users must register with required credentials and log in using valid credentials.
- **AUTH-2:** Authentication must use token-based authentication (e.g., JWT) passed on protected requests (`Authorization: Bearer <token>`).
- **AUTH-3:** All event endpoints (`/api/events`, `/api/events/search`, `/api/events/:id`, `/api/events/:id/book`, `/api/events/:id/add-seats`) and booking endpoints (`/api/bookings/me`, `/api/bookings/:id/cancel`) are **protected** and must reject unauthenticated requests (`401 Unauthorized`).
- **AUTH-4 (Role-Based Access Control):**
  - Only **Admin** users may call `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, and `POST /api/events/:id/add-seats`. Non-admin authenticated users must receive `403 Forbidden`.
  - Public registration (`POST /api/auth/register`) must assign the standard customer role so users cannot self-elevate to Admin.
- **AUTH-5 (Ownership Authorization):** Only the user who created a booking may cancel it (`POST /api/bookings/:id/cancel`). Attempts by any other user (even another customer or another user ID) must be rejected (`403 Forbidden`).

---

## 7. Business Rules

- **RULE-1 (Unique Event Code):** No two events may share an `eventCode`. Creating an event or updating an event with an `eventCode` that already belongs to another event must be rejected with a clear error.
- **RULE-2 (Ticket Count Validation):** When booking tickets, `tickets` must be a whole number (integer) of **at least 1** and **must not exceed `seatsAvailable`**. Non-integers, zero, negative numbers, missing values, or quantities above `seatsAvailable` must be rejected with a clear error, and `seatsAvailable` must remain unchanged.
- **RULE-3 (No Past Events):** An event whose date and time have already passed (`eventDateTime <= currentTime`) cannot be booked.
- **RULE-4 (Booking Record & Price Snapshot):** Every successful booking must be persisted with:
  - User reference
  - Event reference
  - Number of tickets
  - Total price = `ticketPrice (at the time of booking) * number of tickets`
  - Date and time of booking
  - Status (`confirmed` or `cancelled`)
- **RULE-5 (Cancellation Rules):**
  - Only the user who made the booking can cancel it.
  - A booking can only be cancelled **before the event starts** (`currentTime < eventDateTime`).
  - Cancelling marks the booking status as `cancelled` and returns its `tickets` back to the event's `seatsAvailable`.
  - A booking **cannot be cancelled twice** (cancelling an already `cancelled` booking must be rejected with a clear error without changing `seatsAvailable`).
- **RULE-6 (Seat Additions):** Adding seats (`POST /api/events/:id/add-seats`) is Admin-only and must validate a positive whole number of seats to add.

---

## 8. Testing Requirements

- **TEST-1 (TDD Workflow):** Tests must be written **before** implementing functionality, demonstrating a clear **Red-Green-Refactor** pattern in the Git commit history, especially for backend logic.
- **TEST-2 (Coverage & Quality):** Aim for high test coverage with meaningful test cases covering:
  - Authentication (register, login, invalid credentials, missing/invalid JWT, role enforcement)
  - Event CRUD & unique `eventCode` validation
  - Event listing (upcoming only) & multi-criteria search
  - Booking validation (whole number >= 1, insufficient seats, past event, price snapshot, seat deduction)
  - Cancellation validation (owner-only, before event start, double-cancellation rejection, seat restoration)
  - Add-seats validation (Admin-only, positive integer validation)
- **TEST-3 (Test Report Deliverable):** Generate and include a test report showing the results of the test suite.

---

## 9. Git and Documentation Requirements

- **GIT-1 (Fresh Repository):** Start a brand-new Git repository for this kata. The first commit must be dated after receiving the assessment. Reusing or adapting earlier katas (e.g., Sweet Shop or Car Dealership) is strictly prohibited.
- **GIT-2 (Commit Discipline):** Commit frequently with clear, descriptive messages narrating the development journey (reflecting Red-Green-Refactor steps).
- **GIT-3 (AI Co-Authorship Policy):** For every commit where an AI tool was used (boilerplate, tests, debugging, etc.), include **two empty lines** followed by the co-author trailer:
  ```text
  Co-authored-by: AI Tool Name <AI@users.noreply.github.com>
  ```
- **DOC-1 (`README.md`):** Must be comprehensive and include:
  - Clear explanation of the project
  - Detailed local setup and run instructions for both backend and frontend
  - Screenshots of the final application in action
  - Mandatory section titled **`"My AI Usage"`** describing:
    - Which AI tools were used
    - How they were used
    - Reflection on how AI impacted the workflow
- **DOC-2 (AI Chat History — `prompts/`):**
  - Store raw, unedited AI chat history for **every session** used on this assessment inside a `prompts/` folder at the repository root (`.md`, `.json`, `.jsonl`, or `.txt` files, or public share links).
  - Do **not** summarize, edit, or convert the history (only credentials, personal information, and local file paths may be redacted).

---

## 10. Submission Requirements

- **SUB-1 (Submission Format):** Submit via one of two options:
  - **Option 1:** Public GitHub repository link.
  - **Option 2:** Verified Git bundle created from the repository root (`git bundle create <your-full-name>.bundle --all` and verified with `git bundle verify <your-full-name>.bundle`).
- **SUB-2 (Plagiarism Policy):** Submitting code copied from other repositories or developers results in immediate rejection.
- **SUB-3 (Optional Deployed Demo):** Optionally provide a link to a live deployed application (e.g., Vercel, Netlify, Heroku, Render, AWS) for bonus consideration.
- **SUB-4 (Interview Readiness):** Be prepared to explain the architecture, code, tests, and AI usage in detail during the interview.
