# Ajaia Docs — Architecture & Engineering Decisions

## 1. High-Level System Architecture

Ajaia Docs runs as a **single Node.js (`>=20`) + Express service** serving both the REST API (`/api/*`) and the built React + Vite frontend (`dist/`):

```text
┌──────────────────────────────────────────────────────────────┐
│ Browser (React 19 + Tailwind CSS v4 + TipTap v3 Editor)      │
│  - Header 1-click Account Switcher (sends X-User-Id header)  │
│  - Sidebar (My Documents / Shared with Me / Import / Delete) │
│  - TipTap Rich-Text Editor (1.2s debounced auto-save)        │
└───────────────────────────────┬──────────────────────────────┘
                                │ Same-origin HTTP/JSON & Multipart
                                ▼
┌──────────────────────────────────────────────────────────────┐
│ Express 4 Server (server/app.ts, server/index.ts)            │
│  - Static SPA serving from dist/ + non-/api fallback         │
│  - Auth Middleware: X-User-Id lookup against users table     │
│  - Routes: /api/users, /api/documents, /import, /shares      │
│  - Importer: multer (5 MB) -> marked / mammoth -> sanitize   │
│  - Error Handler: structured JSON for 400/401/403/404/413/415│
└───────────────────────────────┬──────────────────────────────┘
                                │ In-process SQL + atomic write
                                ▼
┌──────────────────────────────────────────────────────────────┐
│ SQLite via sql.js (server/db.ts -> data/ajaia.db)            │
│  - Pure WASM SQLite (zero native C++ / node-gyp build deps)  │
│  - Atomic temp-file write + rename on mutations              │
└──────────────────────────────────────────────────────────────┘
```

**Why single-service?** Serving `dist/` directly from Express eliminates cross-origin (CORS) configuration, simplifies deployment to a single Render Web Service, and keeps dev (`vite` proxy on `:5173` -> `:3001`) aligned with production.

---

## 2. Data Model & Access Control

### SQLite Schema (`server/db.ts`)
- **`users`**: `id` (PK), `name`, `email` (UNIQUE), `avatar_color`, `created_at`
- **`documents`**: `id` (PK), `title`, `content_html`, `owner_id` (FK -> `users.id` ON DELETE CASCADE), `source_type` (`created | txt | md | docx`), `created_at`, `updated_at`
- **`document_shares`**: `document_id` (FK -> `documents.id` ON DELETE CASCADE), `user_id` (FK -> `users.id` ON DELETE CASCADE), `role` (`viewer | editor`), `created_at`, composite PK `(document_id, user_id)`

### Role-Based Access Matrix

Every document endpoint resolves caller identity via `X-User-Id` (`401` if missing/unknown) and checks ownership or `document_shares`:

| Action / Endpoint | Owner | Editor | Viewer | Unshared |
| --- | :---: | :---: | :---: | :---: |
| `GET /api/documents/:id` | `200` (+ `shares`) | `200` | `200` (read-only UI) | `403` |
| `PATCH /api/documents/:id` | `200` | `200` | `403` | `403` |
| `DELETE /api/documents/:id` | `200` / `204` | `403` | `403` | `403` |
| `PUT /api/documents/:id/shares` | `200` | `403` | `403` | `403` |
| `DELETE /api/documents/:id/shares/:userId` | `200` | `403` | `403` | `403` |

All stored `content_html` payloads (create, patch, and import) pass through `sanitizeDocumentHtml` (`sanitize-html`) with `allowedTags: ['h1', 'h2', 'h3', 'p', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'br', 'blockquote']` and `allowedAttributes: {}`.

---

## 3. Key Tradeoffs (4-Hour Timebox)

1. **Debounced REST Persistence (Last-Write-Wins) vs. Real-Time OT/CRDT WebSockets**
   - *Choice:* TipTap edits auto-save via `PATCH /api/documents/:id` after a 1.2s debounce, plus an explicit Save button.
   - *Why:* Delivers reliable persistence, clear save-state UX, and predictable integration testing within the timebox without WebSocket room state or CRDT conflict-resolution complexity.

2. **Seeded Header-Based Account Switcher vs. Full OAuth / Session Auth**
   - *Choice:* 3 seeded accounts (`Samiksha`, `Alex`, `Priya`) identified via `X-User-Id`.
   - *Why:* Enables reviewers to test Owner, Editor, and Viewer permissions in one click while still enforcing real server-side 401/403 checks on every API call.

3. **Server-Side Sanitized HTML Import (`marked` / `mammoth` / `sanitize-html`) vs. Pixel-Perfect DOCX Rendering**
   - *Choice:* Convert `.txt`, `.md`, and `.docx` to semantic HTML on the server and sanitize against TipTap's supported tag allowlist.
   - *Why:* Imported files become immediately editable in TipTap with zero XSS risk, trading away complex Word layouts (tables, headers/footers, embedded images).

4. **`sql.js` Pure-WASM SQLite vs. Managed Postgres**
   - *Choice:* `sql.js` backed by atomic `.db-tmp` -> `.db` writes on `data/ajaia.db`.
   - *Why:* Zero native C++ (`node-gyp`) compilation issues on Windows or Linux containers. *Tradeoff:* On Render's free tier, container restarts reset the ephemeral disk back to seeded data unless a persistent disk or external database is attached.

---

## 4. What I Would Build Next (2–4 Additional Hours)
- **Managed PostgreSQL** (via `pg` or Drizzle) for durable multi-instance persistence on Render without ephemeral-disk resets.
- **WebSocket Collaboration & Presence** (Yjs + TipTap Collaboration extension) for live multi-cursor editing.
- **Document Version History** (`document_revisions` snapshots on manual save/import with diff & restore).
- **Export Support** (download any document as `.md`, `.html`, or `.pdf`).
