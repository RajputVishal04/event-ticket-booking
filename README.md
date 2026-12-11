# Event Ticket Booking System

A full-stack **Event Ticket Booking System** built using **Test-Driven Development (TDD)**, clean layered architecture (SOLID principles), **FastAPI + SQLite**, and **React + Tailwind CSS**.

---

## Features

### User & Authentication
- Secure user registration and login (`POST /api/auth/register`, `POST /api/auth/login`) with hashed passwords (`bcrypt`) and **JWT** token-based authentication.
- Role-based access control separating standard **Users** and **Admins**.

### Events & Search
- Browse all upcoming events (`GET /api/events`).
- Multi-criteria search & filtering (`GET /api/events/search`) by event name, venue, category, date range, and price range.
- **Admin Management:** Create (`POST /api/events`), update (`PUT /api/events/:id`), delete (`DELETE /api/events/:id`), and add seats (`POST /api/events/:id/add-seats`) with strict unique `event_code` enforcement.

### Ticket Booking & Cancellation Business Rules
- Book whole-number tickets (`>= 1` and `<= seats_available`) for upcoming events (`POST /api/events/:id/book`) with atomic seat deduction.
- Price snapshot preserved at booking time (`total_price = ticket_price_at_booking * tickets`).
- View personal booking history (`GET /api/bookings/me`) and cancel confirmed upcoming bookings (`POST /api/bookings/:id/cancel`), restoring seats back to the event while preventing unauthorized, post-start, or duplicate cancellations.

---

## Tech Stack

- **Backend:** Python 3.11, FastAPI, SQLAlchemy, SQLite, PyJWT, Passlib (`bcrypt`), Pytest, `pytest-cov`
- **Frontend:** React, Vite, Tailwind CSS v4, React Router, Lucide Icons, Vitest, React Testing Library
- **Development Workflow:** Strict Red-Green-Refactor TDD, Git version control with AI co-authorship tracking

---
## My AI Usage

### AI Tools Used
- **Antigravity IDE (powered by Gemini 4 Hydrogen):** Used as an interactive pair-programming assistant inside the IDE to follow a strict Test-Driven Development (Red-Green-Refactor) workflow, audit edge cases, refactor backend services, and build the React + Tailwind CSS frontend.

### How I Used AI
- **Strict TDD Workflow:** Instructed the AI to work incrementally one requirement at a time—writing failing `pytest` tests first (Red), implementing minimal code to pass them (Green), and refactoring business logic into a clean service layer (Refactor).
- **Edge-Case Hardening & Testing:** Used AI assistance to identify and test edge cases such as booking price snapshots, atomic seat updates, duplicate `event_code` checks, cancellation rules, and Vitest frontend component tests.
- **Frontend & Documentation:** Built responsive UI screens aligned with backend API schemas and verified all test outputs manually.

### Reflection on AI's Impact on My Workflow
- **Positive Impact:** AI sped up test scaffolding, edge-case coverage, and UI styling while keeping backend routers and services cleanly separated.
- **Verification & Guardrails:** Every generated step was reviewed, executed in the terminal (`pytest` and `vitest`), and committed incrementally with AI co-authorship attribution. The complete unedited AI session log is saved in `prompts/antigravity-ide-chat.md`.

## Local Setup & Running Instructions

### 1. Clone the Repository
```bash
git clone <your-repo-url>
cd event-ticket-booking