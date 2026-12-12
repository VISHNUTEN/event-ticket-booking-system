# API Specification — Event Ticket Booking System

Base URL (local development / Bruno `baseUrl`): `http://localhost:4000/api`

All request and response bodies use `Content-Type: application/json`.

---

## Standard Conventions

### Authentication Header
Protected endpoints require a valid JWT sent in the `Authorization` header:
```http
Authorization: Bearer <jwt_token>
```

### Standard Error Response Format
Every error response uses a consistent JSON structure:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable description of the error",
    "details": [
      { "field": "tickets", "message": "Must be a whole number of at least 1" }
    ]
  }
}
```
> `details` is included for field validation errors and omitted for general domain/auth errors.

### Common Auth Error Responses (All Protected Endpoints)
- **`401 Unauthorized`**: Missing `Authorization` header, malformed Bearer token, expired JWT, or invalid JWT signature.
- **`403 Forbidden`**: Authenticated user lacks required role (`ADMIN`) or resource ownership.

---

## 1. Authentication Endpoints

### 1.1 Register User
- **HTTP Method:** `POST`
- **URL:** `/api/auth/register`
- **Purpose:** Create a new customer account.
- **Authentication Required:** No (Public)
- **Authorization Required:** None (always assigns role `CUSTOMER`)
- **Request Body:**
```json
{
  "name": "Aarav Sharma",
  "email": "aarav@example.com",
  "password": "<your-password>"
}
```
- **Expected Response (`201 Created`):**
```json
{
  "user": {
    "id": 1,
    "name": "Aarav Sharma",
    "email": "aarav@example.com",
    "role": "CUSTOMER",
    "createdAt": "2026-12-12T08:00:00.000Z"
  },
  "token": "<jwt_token>"
}
```
- **Possible Error Responses:**
  - `400 Bad Request`: Missing name/email/password, invalid email format, password shorter than minimum length (e.g., 6 chars).
  - `409 Conflict`: Email address is already registered.

---

### 1.2 Login User
- **HTTP Method:** `POST`
- **URL:** `/api/auth/login`
- **Purpose:** Authenticate an existing user (customer or admin) and issue a JWT.
- **Authentication Required:** No (Public)
- **Authorization Required:** None
- **Request Body:**
```json
{
  "email": "aarav@example.com",
  "password": "<your-password>"
}
```
- **Expected Response (`200 OK`):**
```json
{
  "user": {
    "id": 1,
    "name": "Aarav Sharma",
    "email": "aarav@example.com",
    "role": "CUSTOMER"
  },
  "token": "<jwt_token>"
}
```
- **Possible Error Responses:**
  - `400 Bad Request`: Missing or invalid email/password fields.
  - `401 Unauthorized`: Invalid email or password (generic message so valid emails are not leaked).

---

## 2. Event Endpoints (Protected)

### 2.1 Create Event
- **HTTP Method:** `POST`
- **URL:** `/api/events`
- **Purpose:** Add a new event to the catalog.
- **Authentication Required:** Yes (JWT)
- **Authorization Required:** `ADMIN` only
- **Request Body:**
```json
{
  "eventCode": "CONC-2026-01",
  "name": "Indie Music Night",
  "venue": "Bengaluru Palace Grounds",
  "category": "concert",
  "dateTime": "2026-12-25T19:00:00.000Z",
  "ticketPrice": 1200,
  "seatsAvailable": 200
}
```
- **Expected Response (`201 Created`):**
```json
{
  "event": {
    "id": 1,
    "eventCode": "CONC-2026-01",
    "name": "Indie Music Night",
    "venue": "Bengaluru Palace Grounds",
    "category": "concert",
    "dateTime": "2026-12-25T19:00:00.000Z",
    "ticketPrice": 1200,
    "seatsAvailable": 200,
    "createdAt": "2026-12-12T08:15:00.000Z",
    "updatedAt": "2026-12-12T08:15:00.000Z"
  }
}
```
- **Possible Error Responses:**
  - `400 Bad Request`: Missing required fields, negative `ticketPrice`, negative or non-integer `seatsAvailable`, or invalid `dateTime` format.
  - `401 Unauthorized`: Missing or invalid JWT.
  - `403 Forbidden`: Authenticated user is not an `ADMIN`.
  - `409 Conflict`: An event with the same `eventCode` already exists.

---

### 2.2 List Upcoming Events
- **HTTP Method:** `GET`
- **URL:** `/api/events`
- **Purpose:** Retrieve all upcoming events (`dateTime > currentTime`), sorted chronologically by `dateTime` ascending.
- **Authentication Required:** Yes (JWT)
- **Authorization Required:** Any authenticated user (`CUSTOMER` or `ADMIN`)
- **Request Body:** None
- **Expected Response (`200 OK`):**
```json
{
  "events": [
    {
      "id": 1,
      "eventCode": "CONC-2026-01",
      "name": "Indie Music Night",
      "venue": "Bengaluru Palace Grounds",
      "category": "concert",
      "dateTime": "2026-12-25T19:00:00.000Z",
      "ticketPrice": 1200,
      "seatsAvailable": 200
    }
  ]
}
```
- **Possible Error Responses:**
  - `401 Unauthorized`: Missing or invalid JWT.

---

### 2.3 Search & Filter Events
- **HTTP Method:** `GET`
- **URL:** `/api/events/search`
- **Purpose:** Search upcoming events by name, venue, category, date range, and/or price range.
- **Authentication Required:** Yes (JWT)
- **Authorization Required:** Any authenticated user (`CUSTOMER` or `ADMIN`)
- **Query Parameters (all optional, combinable with AND logic):**
  - `name` (string, case-insensitive partial match)
  - `venue` (string, case-insensitive partial match)
  - `category` (string, case-insensitive exact or partial match, e.g. `concert`)
  - `startDate` (ISO-8601 date/datetime, inclusive lower bound on `dateTime`)
  - `endDate` (ISO-8601 date/datetime, inclusive upper bound on `dateTime`)
  - `minPrice` (number >= 0, inclusive lower bound on `ticketPrice`)
  - `maxPrice` (number >= 0, inclusive upper bound on `ticketPrice`)
- **Example URL:** `/api/events/search?category=concert&minPrice=500&maxPrice=2000&startDate=2026-12-20T00:00:00Z`
- **Expected Response (`200 OK`):**
```json
{
  "events": [
    {
      "id": 1,
      "eventCode": "CONC-2026-01",
      "name": "Indie Music Night",
      "venue": "Bengaluru Palace Grounds",
      "category": "concert",
      "dateTime": "2026-12-25T19:00:00.000Z",
      "ticketPrice": 1200,
      "seatsAvailable": 200
    }
  ]
}
```
- **Possible Error Responses:**
  - `400 Bad Request`: Invalid date format, negative price, `minPrice > maxPrice`, or `startDate > endDate`.
  - `401 Unauthorized`: Missing or invalid JWT.

---

### 2.4 Update Event
- **HTTP Method:** `PUT`
- **URL:** `/api/events/:id`
- **Purpose:** Update an existing event's details (name, eventCode, venue, category, dateTime, ticketPrice, seatsAvailable).
- **Authentication Required:** Yes (JWT)
- **Authorization Required:** `ADMIN` only
- **Request Body:**
```json
{
  "eventCode": "CONC-2026-01",
  "name": "Indie Music Night (VIP Edition)",
  "venue": "Bengaluru Palace Grounds",
  "category": "concert",
  "dateTime": "2026-12-26T19:00:00.000Z",
  "ticketPrice": 1500,
  "seatsAvailable": 180
}
```
- **Expected Response (`200 OK`):**
```json
{
  "event": {
    "id": 1,
    "eventCode": "CONC-2026-01",
    "name": "Indie Music Night (VIP Edition)",
    "venue": "Bengaluru Palace Grounds",
    "category": "concert",
    "dateTime": "2026-12-26T19:00:00.000Z",
    "ticketPrice": 1500,
    "seatsAvailable": 180,
    "updatedAt": "2026-12-12T09:00:00.000Z"
  }
}
```
- **Possible Error Responses:**
  - `400 Bad Request`: Invalid event `:id`, missing/invalid body fields, negative price, or negative/non-integer seats.
  - `401 Unauthorized`: Missing or invalid JWT.
  - `403 Forbidden`: Authenticated user is not an `ADMIN`.
  - `404 Not Found`: Event with `:id` does not exist.
  - `409 Conflict`: Updated `eventCode` is already used by a different event.

---

### 2.5 Delete Event
- **HTTP Method:** `DELETE`
- **URL:** `/api/events/:id`
- **Purpose:** Delete an event from the catalog.
- **Authentication Required:** Yes (JWT)
- **Authorization Required:** `ADMIN` only
- **Request Body:** None
- **Expected Response (`200 OK`):**
```json
{
  "message": "Event deleted successfully"
}
```
- **Possible Error Responses:**
  - `400 Bad Request`: Invalid event `:id` parameter.
  - `401 Unauthorized`: Missing or invalid JWT.
  - `403 Forbidden`: Authenticated user is not an `ADMIN`.
  - `404 Not Found`: Event with `:id` does not exist.
  - `409 Conflict`: Event has existing bookings and cannot be deleted without breaking booking history.

---

### 2.6 Add Seats to Event
- **HTTP Method:** `POST`
- **URL:** `/api/events/:id/add-seats`
- **Purpose:** Increase `seatsAvailable` on an existing event by a specified whole number.
- **Authentication Required:** Yes (JWT)
- **Authorization Required:** `ADMIN` only
- **Request Body:**
```json
{
  "seats": 50
}
```
- **Expected Response (`200 OK`):**
```json
{
  "event": {
    "id": 1,
    "eventCode": "CONC-2026-01",
    "name": "Indie Music Night",
    "seatsAvailable": 250
  }
}
```
- **Possible Error Responses:**
  - `400 Bad Request`: `seats` is not a whole number >= 1, or invalid `:id`.
  - `401 Unauthorized`: Missing or invalid JWT.
  - `403 Forbidden`: Authenticated user is not an `ADMIN`.
  - `404 Not Found`: Event with `:id` does not exist.

---

## 3. Booking Endpoints (Protected)

### 3.1 Book Tickets for Event
- **HTTP Method:** `POST`
- **URL:** `/api/events/:id/book`
- **Purpose:** Book one or more tickets for an upcoming event, atomically deducting `seatsAvailable` and creating a `confirmed` booking record.
- **Authentication Required:** Yes (JWT)
- **Authorization Required:** Any authenticated user (`CUSTOMER` or `ADMIN`)
- **Request Body:**
```json
{
  "tickets": 2
}
```
- **Expected Response (`201 Created`):**
```json
{
  "booking": {
    "id": 10,
    "userId": 1,
    "eventId": 1,
    "tickets": 2,
    "totalPrice": 2400,
    "status": "confirmed",
    "bookedAt": "2026-12-12T09:30:00.000Z",
    "event": {
      "id": 1,
      "eventCode": "CONC-2026-01",
      "name": "Indie Music Night",
      "venue": "Bengaluru Palace Grounds",
      "dateTime": "2026-12-25T19:00:00.000Z",
      "seatsAvailable": 198
    }
  }
}
```
- **Possible Error Responses:**
  - `400 Bad Request`:
    - `tickets` is missing, `<= 0`, or not a whole number (e.g. `1.5`, `"two"`, `0`, `-2`).
    - Event date and time have already passed (`event.dateTime <= now`).
    - Requested `tickets` exceeds `seatsAvailable` (seat count remains unchanged).
  - `401 Unauthorized`: Missing or invalid JWT.
  - `404 Not Found`: Event with `:id` does not exist.

---

### 3.2 View My Bookings
- **HTTP Method:** `GET`
- **URL:** `/api/bookings/me`
- **Purpose:** Retrieve all bookings belonging to the currently logged-in user, including associated event details, ordered by `bookedAt` descending.
- **Authentication Required:** Yes (JWT)
- **Authorization Required:** Any authenticated user (returns only `req.user.id` bookings)
- **Request Body:** None
- **Expected Response (`200 OK`):**
```json
{
  "bookings": [
    {
      "id": 10,
      "userId": 1,
      "eventId": 1,
      "tickets": 2,
      "totalPrice": 2400,
      "status": "confirmed",
      "bookedAt": "2026-12-12T09:30:00.000Z",
      "cancelledAt": null,
      "event": {
        "id": 1,
        "eventCode": "CONC-2026-01",
        "name": "Indie Music Night",
        "venue": "Bengaluru Palace Grounds",
        "category": "concert",
        "dateTime": "2026-12-25T19:00:00.000Z",
        "ticketPrice": 1200
      }
    }
  ]
}
```
- **Possible Error Responses:**
  - `401 Unauthorized`: Missing or invalid JWT.

---

### 3.3 Cancel a Booking
- **HTTP Method:** `POST`
- **URL:** `/api/bookings/:id/cancel`
- **Purpose:** Cancel a confirmed booking owned by the logged-in user before the event starts, and return its tickets to the event's `seatsAvailable`.
- **Authentication Required:** Yes (JWT)
- **Authorization Required:** Booking owner only (`booking.userId === req.user.id`)
- **Request Body:** None
- **Expected Response (`200 OK`):**
```json
{
  "booking": {
    "id": 10,
    "userId": 1,
    "eventId": 1,
    "tickets": 2,
    "totalPrice": 2400,
    "status": "cancelled",
    "bookedAt": "2026-12-12T09:30:00.000Z",
    "cancelledAt": "2026-12-12T10:00:00.000Z"
  }
}
```
- **Possible Error Responses:**
  - `400 Bad Request`:
    - Invalid booking `:id`.
    - Event has already started (`now >= event.dateTime`).
    - Booking has already been cancelled (cannot cancel twice; `seatsAvailable` unchanged).
  - `401 Unauthorized`: Missing or invalid JWT.
  - `403 Forbidden`: Booking belongs to a different user.
  - `404 Not Found`: Booking with `:id` does not exist.

---

## 4. Optional Supporting Endpoint

### 4.1 Health Check (Optional Helper)
- **HTTP Method:** `GET`
- **URL:** `/api/health`
- **Purpose:** Verify API server and database connectivity during local startup or deployment checks.
- **Authentication Required:** No
- **Expected Response (`200 OK`):** `{ "status": "ok" }`
