# Database Design — Event Ticket Booking System

This document defines the relational database schema for the Event Ticket Booking System using **SQLite** managed through **Prisma ORM** (persistent file database, easily portable to PostgreSQL).

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : "places"
    EVENTS ||--o{ BOOKINGS : "receives"

    USERS {
        int id PK
        string name
        string email UK
        string password_hash
        string role
        datetime created_at
        datetime updated_at
    }

    EVENTS {
        int id PK
        string event_code UK
        string name
        string venue
        string category
        datetime date_time
        decimal ticket_price
        int seats_available
        datetime created_at
        datetime updated_at
    }

    BOOKINGS {
        int id PK
        int user_id FK
        int event_id FK
        int tickets
        decimal total_price
        string status
        datetime booked_at
        datetime cancelled_at
    }
```

---

## 2. Table Specifications

### 2.1 `users`
Stores registered customers and admin accounts.

| Column | Prisma / SQL Type | Constraints | Description |
|---|---|---|---|
| `id` | `Int` / `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Unique user identifier |
| `name` | `String` / `TEXT` | `NOT NULL` | Full display name of the user |
| `email` | `String` / `TEXT` | `NOT NULL`, `UNIQUE` | Normalized (lowercase) email address used to log in |
| `password_hash` | `String` / `TEXT` | `NOT NULL` | Bcrypt password hash (never plaintext) |
| `role` | `String` / `TEXT` | `NOT NULL`, `DEFAULT 'CUSTOMER'` | Allowed values: `'CUSTOMER'` or `'ADMIN'` |
| `created_at` | `DateTime` / `DATETIME` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Record creation timestamp |
| `updated_at` | `DateTime` / `DATETIME` | `NOT NULL` | Record last-updated timestamp |

**Unique Constraints & Indexes:**
- `PK_users_id` on `id`
- `UQ_users_email` unique index on `email` (fast login lookup & duplicate registration prevention)

---

### 2.2 `events`
Stores all events created by Admin users.

| Column | Prisma / SQL Type | Constraints | Description |
|---|---|---|---|
| `id` | `Int` / `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Unique event identifier |
| `event_code` | `String` / `TEXT` | `NOT NULL`, `UNIQUE` | Unique business event code (e.g., `CONF-2026-01`) |
| `name` | `String` / `TEXT` | `NOT NULL` | Event title |
| `venue` | `String` / `TEXT` | `NOT NULL` | Physical or virtual venue name |
| `category` | `String` / `TEXT` | `NOT NULL` | Event category (e.g., `concert`, `conference`, `sports`, `theatre`) |
| `date_time` | `DateTime` / `DATETIME` | `NOT NULL` | Scheduled event start date and time (UTC ISO-8601) |
| `ticket_price` | `Decimal` / `NUMERIC` | `NOT NULL`, `CHECK (ticket_price >= 0)` | Price per ticket at the current point in time |
| `seats_available` | `Int` / `INTEGER` | `NOT NULL`, `CHECK (seats_available >= 0)` | Current remaining seats available for booking |
| `created_at` | `DateTime` / `DATETIME` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Record creation timestamp |
| `updated_at` | `DateTime` / `DATETIME` | `NOT NULL` | Record last-updated timestamp |

> **Note on Monetary Precision:** In implementation, storing `ticket_price` and `total_price` as exact decimal values (rounded to 2 decimal places) or integer minor units avoids floating-point drift. Using Prisma `Decimal` (or integer cents converted at the API boundary) ensures `ticket_price * tickets` is always exact.

**Unique Constraints & Indexes:**
- `PK_events_id` on `id`
- `UQ_events_event_code` unique index on `event_code` (enforces Business Rule: no two events share an event code)
- `IDX_events_date_time` index on `date_time` (speeds up upcoming event queries and date-range search)
- `IDX_events_category` index on `category` (speeds up category filtering)
- `IDX_events_ticket_price` index on `ticket_price` (speeds up price-range filtering)

---

### 2.3 `bookings`
Stores ticket reservations made by users for specific events.

| Column | Prisma / SQL Type | Constraints | Description |
|---|---|---|---|
| `id` | `Int` / `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Unique booking identifier |
| `user_id` | `Int` / `INTEGER` | `NOT NULL`, `FOREIGN KEY -> users(id) ON DELETE RESTRICT` | User who created the booking |
| `event_id` | `Int` / `INTEGER` | `NOT NULL`, `FOREIGN KEY -> events(id) ON DELETE RESTRICT` | Event that was booked |
| `tickets` | `Int` / `INTEGER` | `NOT NULL`, `CHECK (tickets >= 1)` | Number of tickets booked (whole number >= 1) |
| `total_price` | `Decimal` / `NUMERIC` | `NOT NULL`, `CHECK (total_price >= 0)` | Snapshot of `event.ticket_price * tickets` at booking time |
| `status` | `String` / `TEXT` | `NOT NULL`, `DEFAULT 'confirmed'` | Allowed values: `'confirmed'` or `'cancelled'` |
| `booked_at` | `DateTime` / `DATETIME` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Date and time when booking was created |
| `cancelled_at` | `DateTime` / `DATETIME` | `NULLABLE` | Timestamp when booking was cancelled (`NULL` while confirmed) |

**Foreign Keys & Relationships:**
- `users (1) ---> (0..*) bookings` via `bookings.user_id -> users.id`
- `events (1) ---> (0..*) bookings` via `bookings.event_id -> events.id`
- `ON DELETE RESTRICT` on `event_id`: Prevents silently erasing booking history if an Admin attempts to delete an event that has existing bookings (the API should explicitly reject deleting an event with bookings, or handle cancellation policy clearly — see `API_SPECIFICATION.md`).

**Indexes:**
- `PK_bookings_id` on `id`
- `IDX_bookings_user_id_booked_at` composite index on `(user_id, booked_at)` (optimizes `GET /api/bookings/me` sorted by newest first)
- `IDX_bookings_event_id` index on `event_id` (optimizes checking bookings linked to an event)

---

## 3. Data Integrity & Transaction Rules

1. **Booking Atomicity:**
   - Creating a booking executes inside a single database transaction:
     - Conditional update: `UPDATE events SET seats_available = seats_available - :tickets WHERE id = :eventId AND seats_available >= :tickets`
     - Insert row into `bookings` with `total_price = event.ticket_price * tickets` and `status = 'confirmed'`.
   - If any validation fails or rows affected = 0, the transaction rolls back and `seats_available` remains untouched.

2. **Cancellation Atomicity:**
   - Cancelling a booking executes inside a single database transaction:
     - Conditional update: `UPDATE bookings SET status = 'cancelled', cancelled_at = :now WHERE id = :bookingId AND user_id = :userId AND status = 'confirmed'`
     - Increment `events.seats_available = seats_available + booking.tickets`.
   - Prevents double-cancellation race conditions even if two cancel requests arrive simultaneously.
