# Ajaia Docs — Submission Summary

## Deliverables Index
- **Live Deployed App:** https://ajaia-docs-eiy8.onrender.com
- **GitHub Repository:** https://github.com/samikshagla/ajaia-docs.git
- **Walkthrough Video:** `[PASTE_WALKTHROUGH_VIDEO_URL_HERE]` *(also tracked in [VIDEO_URL.txt](VIDEO_URL.txt))*
- **Documentation:**
  - [README.md](README.md) — Overview, demo accounts, local setup, upload specs, Render config
  - [ARCHITECTURE.md](ARCHITECTURE.md) — System architecture, schema, ACL matrix, tradeoffs, next steps
  - [AI_WORKFLOW.md](AI_WORKFLOW.md) — AI tools used, steered/rejected decisions, verification summary
  - [PROCESS_LOG.md](PROCESS_LOG.md) — Engineering decision and milestone log
  - [sample-import.md](sample-import.md) — Ready-to-upload Markdown test fixture

---

## Reviewer Quickstart

### Live App & Seeded Accounts
Open **https://ajaia-docs-eiy8.onrender.com** and use the **Demo Account** switcher in the header:
- **Samiksha (`user-samiksha`):** Owner of *Ajaia Docs — Q4 Product Spec*; Viewer on *Engineering Onboarding Checklist*.
- **Alex (`user-alex`):** Owner of *Engineering Onboarding Checklist*; Editor on *Ajaia Docs — Q4 Product Spec*.
- **Priya (`user-priya`):** Viewer on *Ajaia Docs — Q4 Product Spec*.

### Local Run Instructions
```bash
npm install
npm run dev     # Express API (:3001) + Vite frontend (:5173)
npm test        # Vitest + Supertest integration suite (8 tests)
npm run build   # Builds dist/ + dist-server/
npm start       # Single-service production server on http://localhost:3001
```

---

## What Is Working End-to-End
- **Document Workspace:** Create, edit (with 1.2s debounced auto-save + manual Save), and delete owned documents with confirmation.
- **Rich-Text Editor:** TipTap formatting (`H1`–`H3`, Bold, Italic, Underline, Bullet List, Numbered List) with unlayered `.ProseMirror` CSS so headings and lists render accurately.
- **Access Control & Sharing:** Owner-only `Share` modal (`PUT /api/documents/:id/shares`, `DELETE /api/documents/:id/shares/:userId`), Editor write access, Viewer read-only lock + banner, and server-side `403` enforcement.
- **File Import:** Upload `.txt`, `.md`, and `.docx` (max 5 MB) with clear `400`/`413`/`415` error handling and `sanitize-html` allowlist protection.
- **Single-Service Production Deployment:** Express serves both `/api/*` and `dist/` static assets live on Render.

## Intentionally Deprioritized (4-Hour Timebox)
- Real-time multi-cursor WebSocket sync (uses debounced REST last-write-wins instead).
- Full OAuth/password sessions (uses seeded 1-click `X-User-Id` switcher instead).
- Managed external database (uses pure-WASM `sql.js`; Render free-tier disk resets to seeded state on restart).
- Document revision history and PDF/Markdown export.
