# AI Workflow & Engineering Reflection

## 1. Tools Used
- **Google Antigravity** (primary coding agent for scaffolding, backend/frontend implementation, test authoring, and build verification).
- **Gemini** (architecture planning, milestone decomposition, and tradeoff review).

---

## 2. Where AI Materially Sped Up Execution
- **Full-Stack TypeScript Scaffolding:** Rapidly wired Express 4, Zod validation, structured error handling, Vite + Tailwind CSS v4, and TypeScript project configs (`tsconfig.json`, `tsconfig.client.json`, `tsconfig.server.json`).
- **TipTap Integration & Modals:** Built the TipTap editor (`StarterKit` + `Underline`), debounced auto-save state machine, drag-and-drop `ImportModal`, and `ShareModal` cleanly in one pass.
- **Integration Test Suite:** Generated real `.docx` buffers using `docx` in `tests/api.test.ts` alongside `vitest` + `supertest` assertions for persistence, sanitization, 400/413/415 import errors, and 403 role enforcement.

---

## 3. Concrete AI Outputs Steered, Changed, or Rejected
Logged across [PROCESS_LOG.md](PROCESS_LOG.md) during build execution:

1. **Enforced Plan-First Milestone Decomposition:** Rejected one-shotting the whole app in favor of 4 sequential, verifiable milestones (DB/CRUD -> ACL/Import/Tests -> Frontend/Static Serving -> Docs/Verification).
2. **Rejected `node:sqlite` in Favor of `sql.js`:** `node:sqlite` requires `--experimental-sqlite` on Node 22.12 and introduces runtime flag/version risk on Render; switched to pure-WASM `sql.js` with atomic file persistence (`data/ajaia.db`) and zero native `node-gyp` dependencies.
3. **Caught & Specified `sanitize-html` Allowlist + TipTap Underline:** Explicitly locked the allowlist (`h1, h2, h3, p, strong, b, em, i, u, ul, ol, li, br, blockquote`) so headings and underlines (`@tiptap/extension-underline`) survive import sanitization while `<script>`, `<iframe>`, and event handlers are stripped. Also disabled StarterKit's bundled `underline` option in TipTap v3 to prevent duplicate extension registration.
4. **Prevented Tailwind Preflight CSS Stripping:** Explicitly required unlayered `.ProseMirror` CSS rules (`h1`–`h3`, `ul`, `ol`, `li`, `blockquote`) in `src/index.css` so Tailwind CSS Preflight would not flatten headings or strip list bullets/numbers.
5. **Caught Missing `process.env.PORT` Fallback:** Updated `server/index.ts` from `process.env.PORT ?? 3001` to `Number(process.env.PORT || 3001)` before Render deployment so empty/unassigned port env values bind cleanly.

---

## 4. Verification of Correctness & UX
- **Type Safety:** `npm run typecheck` (`tsc -p tsconfig.json && tsc -p tsconfig.client.json`) verified server, tests, and React client strictly.
- **Automated Integration Tests:** `npm test` (`vitest run`) executed 8 `supertest` integration tests covering SQLite file persistence across DB close/reopen, owner/editor/viewer `403` enforcement, `.txt`/`.md`/`.docx` imports + XSS stripping, `400`/`413`/`415` import errors, and SPA static serving.
- **Production Build & Live Smoke Checks:** Verified `npm run build` (`vite build` + `tsc -p tsconfig.server.json`), local `npm start` (`http://localhost:3001/api/health`), and multi-account Owner/Editor/Viewer flows on the live Render deployment (`https://ajaia-docs-eiy8.onrender.com`).
