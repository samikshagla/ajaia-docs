# Ajaia Docs — Engineering Process Log

Tracks architecture decisions, milestone execution, and verification across the 4-hour build.

## Project Decisions
- **Runtime & Deployment:** Single Node.js (`>=20`) + Express service serving `/api/*` and built Vite assets (`dist/`) in production for zero CORS issues.
- **Database:** `sql.js` persisted atomically to `data/ajaia.db` on writes (zero native C++ / `node-gyp` dependencies on Windows or Render).
- **Auth Model:** Lightweight seeded accounts (`Samiksha`, `Alex`, `Priya`) identified via `X-User-Id` request header for 1-click switching and deterministic integration testing.
- **Sanitization Allowlist:** `h1, h2, h3, p, strong, b, em, i, u, ul, ol, li, br, blockquote` via `sanitize-html` (Milestone 2).

## Milestones
- [x] **Milestone 1:** Project scaffold, `sql.js` schema (`users`, `documents`, `document_shares`), auto-seeder (3 users, 2 sample docs), and Express `users` + `documents` CRUD routes. Verified cleanly with `npm install` and `npm run typecheck`.
- [x] **Milestone 2:** Sharing ACL (`PUT /api/documents/:id/shares`, `DELETE /api/documents/:id/shares/:userId` with owner-only 403 enforcement), file importer (`POST /api/documents/import` for `.txt`, `.md` via `marked`, `.docx` via `mammoth`, 5 MB limit with 400/413/415 error mapping, and `sanitize-html` allowlist), and `vitest` + `supertest` integration tests in `tests/api.test.ts`.
- [x] **Milestone 3:** React + Vite + Tailwind + TipTap frontend (`Header` 1-click switcher, `Sidebar`, `DocumentEditor` with `@tiptap/extension-underline` + `.ProseMirror` CSS + debounced auto-save + viewer read-only lock, `ImportModal`, `ShareModal`, `DeleteConfirmModal`, and `ToastContainer`) plus Express static `dist/` serving and SPA fallback.
- [x] **Milestone 4:** `ARCHITECTURE.md`, `README.md`, `AI_WORKFLOW.md`, `SUBMISSION.md`, `VIDEO_URL.txt`, and final verification.
