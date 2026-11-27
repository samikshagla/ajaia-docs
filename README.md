# Ajaia Docs

A lightweight, Google Docs–inspired collaborative document workspace built with **React**, **Vite**, **Tailwind CSS**, **TipTap**, **Express**, and **SQLite (`sql.js`)**.

- **Live App:** https://ajaia-docs-eiy8.onrender.com
- **Repository:** https://github.com/samikshagla/ajaia-docs.git

---

## Key Features
- **Rich-Text Editing (TipTap):** Supports headings (`H1`–`H3`), bold, italic, underline, bullet lists, numbered lists, manual save, and ~1.2s debounced auto-save with live save-state feedback (`Saved`, `Saving...`, `Unsaved changes`).
- **Role-Based Access Control (ACL):** Document **Owners** can edit, delete, and manage sharing; **Editors** can edit content and titles; **Viewers** see a read-only banner with locked editor controls.
- **File Upload & Import:** Import `.txt`, `.md`, and `.docx` files directly into editable documents with server-side HTML sanitization.
- **1-Click Account Switcher:** Instant switching between seeded demo accounts (`Samiksha`, `Alex`, `Priya`) to verify Owner/Editor/Viewer flows without login friction.

---

## Seeded Demo Accounts (Reviewer Quickstart)

Use the **Demo Account** switcher in the top-right header to switch personas with one click:

| Account | User ID | Email | Seeded Access |
| --- | --- | --- | --- |
| **Samiksha** | `user-samiksha` | `samiksha@ajaia.dev` | **Owner** of *Ajaia Docs — Q4 Product Spec*; **Viewer** on *Engineering Onboarding Checklist* |
| **Alex** | `user-alex` | `alex@ajaia.dev` | **Owner** of *Engineering Onboarding Checklist*; **Editor** on *Ajaia Docs — Q4 Product Spec* |
| **Priya** | `user-priya` | `priya@ajaia.dev` | **Viewer** on *Ajaia Docs — Q4 Product Spec* |

> **Tip:** A sample Markdown file ([sample-import.md](sample-import.md)) is included in the repository root for testing the **Import File** modal.

---

## Local Setup & Commands

**Prerequisites:** Node.js `>=20` and npm.

```bash
# 1. Install dependencies
npm install

# 2. Start development servers concurrently (Express API on :3001 + Vite HMR on :5173)
npm run dev

# 3. Run typecheck (server, tests, and client)
npm run typecheck

# 4. Run Vitest + Supertest integration suite
npm test

# 5. Build client (dist/) + server (dist-server/) and run production single-service app
npm run build
npm start
```

In production mode (`npm start`), Express serves both `/api/*` endpoints and the built static frontend from `dist/` on `http://localhost:3001` (or `process.env.PORT`).

---

## File Upload & Import Specification

`POST /api/documents/import` accepts `multipart/form-data` with field `file` (and optional `title`):

- **Supported Formats:** `.txt` (plain text converted to escaped paragraphs), `.md` (parsed via `marked`), `.docx` (converted via `mammoth`).
- **Size Limit:** **5 MB** (`5 * 1024 * 1024` bytes).
- **Sanitization:** Output HTML is sanitized server-side via `sanitize-html` using an explicit allowlist: `h1, h2, h3, p, strong, b, em, i, u, ul, ol, li, br, blockquote` (all attributes stripped).
- **Validation & HTTP Errors:**
  - `400 Bad Request`: Missing multipart `file` (`MISSING_FILE`), 0-byte upload (`EMPTY_FILE`), or malformed `.docx` (`IMPORT_PARSE_ERROR`).
  - `413 Payload Too Large`: File exceeds 5 MB (`FILE_TOO_LARGE`).
  - `415 Unsupported Media Type`: Any extension other than `.txt`, `.md`, or `.docx` (`UNSUPPORTED_MEDIA_TYPE`).

---

## Render Deployment Configuration

Deployed as a single Node.js Web Service on Render:

- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Port Binding:** Server reads `process.env.PORT || 3001` (`server/index.ts`).
- **Database Persistence Note:** `sql.js` persists atomically to `data/ajaia.db`. On Render's free tier, the local filesystem is ephemeral across service restarts/redeploys—restarting resets `data/ajaia.db` cleanly to the seeded users and sample documents. Attaching a persistent disk (or swapping to Postgres) preserves edits across deploys.
