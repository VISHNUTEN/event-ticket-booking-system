# AI Conversation History (`prompts/`)

This directory stores the **raw, unedited AI conversation logs** saved by **Google Antigravity** during the development of the Event Ticket Booking System.

---

## Provenance & File Inventory

Per the assessment requirements, raw session logs are preserved **exactly as saved by the tool in `.jsonl` format** without summarizing, rewriting, or converting prompts or responses:

| File | Scope Covered | Source Session |
|---|---|---|
| `session-01-main-antigravity.jsonl` | Requirements analysis, architecture/DB/API design, Phases 1–10 planning, TDD backend, frontend SPA, integration, and documentation | Main Antigravity session (`cf7437a8`) |
| `session-02-browser-e2e.jsonl` | Phase 9 live browser end-to-end Customer & Admin walkthrough | Antigravity browser subagent (`09d49273`) |
| `session-03-browser-screenshots.jsonl` | Phase 10 live application screenshot capture across all 10 screens | Antigravity browser subagent (`30e11161`) |

---

## Redactions Applied (Per Assessment Guidelines)

In accordance with the assessment rule (*"You may redact credentials, personal information and local file paths"*), **only** the following items were replaced while leaving all prompts, reasoning, and responses intact:
- Local OS home path -> `<LOCAL_HOME>`
- Local Git author name and personal email -> `<USER_NAME>`, `<REDACTED_EMAIL>`
- Temporary local verification passwords and JWT test keys -> `<REDACTED_TEMP_PASSWORD>`, `<REDACTED_TEMP_JWT_SECRET>`

---

## Note on Ongoing / Final Session Turns

- `session-01-main-antigravity.jsonl` was exported during Phase 10 before the final Phase 10 completion message and Phase 11 verification. Before final submission in Phase 11, refresh `session-01-main-antigravity.jsonl` from the active Antigravity `transcript.jsonl` (and include any separate external AI sessions, if used).
