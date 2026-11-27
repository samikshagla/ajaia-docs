import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { initDatabase, type DatabaseStore } from '../server/db.js';

const SAMIKSHA = 'user-samiksha';
const ALEX = 'user-alex';
const PRIYA = 'user-priya';

describe('Ajaia Docs API (Milestone 2)', () => {
  const storesToClose: DatabaseStore[] = [];
  const tempDirsToRemove: string[] = [];

  async function setupApp(dbPath: string | null = ':memory:') {
    const store = await initDatabase(dbPath);
    storesToClose.push(store);
    return { store, app: createApp(store) };
  }

  function makeTempDbPath(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajaia-test-'));
    tempDirsToRemove.push(dir);
    return path.join(dir, 'ajaia.db');
  }

  afterEach(() => {
    while (storesToClose.length > 0) {
      storesToClose.pop()?.close();
    }
    while (tempDirsToRemove.length > 0) {
      const dir = tempDirsToRemove.pop();
      if (dir) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  describe('Auth & Persistence', () => {
    it('lists seeded users and enforces X-User-Id on document routes', async () => {
      const { app } = await setupApp();

      const usersRes = await request(app).get('/api/users');
      expect(usersRes.status).toBe(200);
      expect(usersRes.body.users).toHaveLength(3);
      expect(usersRes.body.users.map((u: { id: string }) => u.id)).toEqual([
        ALEX,
        PRIYA,
        SAMIKSHA,
      ]);

      const noAuth = await request(app).get('/api/documents');
      expect(noAuth.status).toBe(401);

      const unknownAuth = await request(app)
        .get('/api/documents')
        .set('X-User-Id', 'user-unknown');
      expect(unknownAuth.status).toBe(401);
    });

    it('persists documents, edits, and shares across SQLite DB reopen', async () => {
      const dbPath = makeTempDbPath();

      const first = await setupApp(dbPath);
      const createRes = await request(first.app)
        .post('/api/documents')
        .set('X-User-Id', SAMIKSHA)
        .send({ title: 'Persistent Spec', contentHtml: '<p>Initial</p>' });
      expect(createRes.status).toBe(201);
      const docId = createRes.body.document.id as string;

      const patchRes = await request(first.app)
        .patch(`/api/documents/${docId}`)
        .set('X-User-Id', SAMIKSHA)
        .send({
          title: 'Persistent Spec v2',
          contentHtml: '<p>Updated</p><script>alert(1)</script>',
        });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.document.contentHtml).toBe('<p>Updated</p>');

      const shareRes = await request(first.app)
        .put(`/api/documents/${docId}/shares`)
        .set('X-User-Id', SAMIKSHA)
        .send({ userId: PRIYA, role: 'editor' });
      expect(shareRes.status).toBe(200);

      first.store.close();
      storesToClose.pop();

      const reopened = await setupApp(dbPath);
      const getAsOwner = await request(reopened.app)
        .get(`/api/documents/${docId}`)
        .set('X-User-Id', SAMIKSHA);
      expect(getAsOwner.status).toBe(200);
      expect(getAsOwner.body.document.title).toBe('Persistent Spec v2');
      expect(getAsOwner.body.document.contentHtml).toBe('<p>Updated</p>');
      expect(getAsOwner.body.shares).toHaveLength(1);
      expect(getAsOwner.body.shares[0]).toMatchObject({
        userId: PRIYA,
        role: 'editor',
      });

      const getAsPriya = await request(reopened.app)
        .get(`/api/documents/${docId}`)
        .set('X-User-Id', PRIYA);
      expect(getAsPriya.status).toBe(200);
      expect(getAsPriya.body.role).toBe('editor');
    });
  });

  describe('Sharing ACL & Role-Based 403 Enforcement', () => {
    it('enforces owner-only sharing, viewer read-only, and editor write-only permissions', async () => {
      const { app } = await setupApp();

      const createRes = await request(app)
        .post('/api/documents')
        .set('X-User-Id', SAMIKSHA)
        .send({ title: 'ACL Test Doc', contentHtml: '<p>Secret content</p>' });
      expect(createRes.status).toBe(201);
      const docId = createRes.body.document.id as string;

      // Unshared user (Alex) is blocked from reading, editing, deleting, and managing shares
      expect(
        (await request(app).get(`/api/documents/${docId}`).set('X-User-Id', ALEX)).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .patch(`/api/documents/${docId}`)
            .set('X-User-Id', ALEX)
            .send({ title: 'Hacked' })
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .put(`/api/documents/${docId}/shares`)
            .set('X-User-Id', ALEX)
            .send({ userId: PRIYA, role: 'editor' })
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .delete(`/api/documents/${docId}/shares/${PRIYA}`)
            .set('X-User-Id', ALEX)
        ).status,
      ).toBe(403);

      // Owner shares with Alex as viewer
      const shareViewer = await request(app)
        .put(`/api/documents/${docId}/shares`)
        .set('X-User-Id', SAMIKSHA)
        .send({ userId: ALEX, role: 'viewer' });
      expect(shareViewer.status).toBe(200);
      expect(shareViewer.body.shares).toHaveLength(1);
      expect(shareViewer.body.shares[0]).toMatchObject({ userId: ALEX, role: 'viewer' });

      // Viewer can read (without seeing owner's share list), cannot edit, share, or delete
      const viewerGet = await request(app)
        .get(`/api/documents/${docId}`)
        .set('X-User-Id', ALEX);
      expect(viewerGet.status).toBe(200);
      expect(viewerGet.body.role).toBe('viewer');
      expect(viewerGet.body.shares).toBeUndefined();

      expect(
        (
          await request(app)
            .patch(`/api/documents/${docId}`)
            .set('X-User-Id', ALEX)
            .send({ contentHtml: '<p>Viewer edit attempt</p>' })
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .put(`/api/documents/${docId}/shares`)
            .set('X-User-Id', ALEX)
            .send({ userId: PRIYA, role: 'viewer' })
        ).status,
      ).toBe(403);
      expect(
        (await request(app).delete(`/api/documents/${docId}`).set('X-User-Id', ALEX)).status,
      ).toBe(403);

      // Owner upgrades Alex to editor
      const upgradeEditor = await request(app)
        .put(`/api/documents/${docId}/shares`)
        .set('X-User-Id', SAMIKSHA)
        .send({ userId: ALEX, role: 'editor' });
      expect(upgradeEditor.status).toBe(200);
      expect(upgradeEditor.body.shares[0]).toMatchObject({ userId: ALEX, role: 'editor' });

      // Editor can PATCH, but still gets 403 on sharing and DELETE
      const editorPatch = await request(app)
        .patch(`/api/documents/${docId}`)
        .set('X-User-Id', ALEX)
        .send({ contentHtml: '<p>Edited by Alex</p>' });
      expect(editorPatch.status).toBe(200);
      expect(editorPatch.body.document.contentHtml).toBe('<p>Edited by Alex</p>');

      expect(
        (
          await request(app)
            .put(`/api/documents/${docId}/shares`)
            .set('X-User-Id', ALEX)
            .send({ userId: PRIYA, role: 'viewer' })
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .delete(`/api/documents/${docId}/shares/${ALEX}`)
            .set('X-User-Id', ALEX)
        ).status,
      ).toBe(403);
      expect(
        (await request(app).delete(`/api/documents/${docId}`).set('X-User-Id', ALEX)).status,
      ).toBe(403);

      // Owner revokes Alex's share; Alex loses access immediately
      const revokeRes = await request(app)
        .delete(`/api/documents/${docId}/shares/${ALEX}`)
        .set('X-User-Id', SAMIKSHA);
      expect(revokeRes.status).toBe(200);
      expect(revokeRes.body.shares).toEqual([]);

      expect(
        (await request(app).get(`/api/documents/${docId}`).set('X-User-Id', ALEX)).status,
      ).toBe(403);

      // Deleting non-existent share returns 404; sharing with owner returns 400; unknown user returns 404
      expect(
        (
          await request(app)
            .delete(`/api/documents/${docId}/shares/${ALEX}`)
            .set('X-User-Id', SAMIKSHA)
        ).status,
      ).toBe(404);
      expect(
        (
          await request(app)
            .put(`/api/documents/${docId}/shares`)
            .set('X-User-Id', SAMIKSHA)
            .send({ userId: SAMIKSHA, role: 'editor' })
        ).status,
      ).toBe(400);
      expect(
        (
          await request(app)
            .put(`/api/documents/${docId}/shares`)
            .set('X-User-Id', SAMIKSHA)
            .send({ userId: 'user-nobody', role: 'viewer' })
        ).status,
      ).toBe(404);
    });
  });

  describe('File Upload & Import (POST /api/documents/import)', () => {
    it('imports .txt files as sanitized paragraph HTML', async () => {
      const { app } = await setupApp();

      const txtContent = 'Hello <script>alert("xss")</script>\nSecond line\n\nSecond paragraph.';
      const res = await request(app)
        .post('/api/documents/import')
        .set('X-User-Id', SAMIKSHA)
        .attach('file', Buffer.from(txtContent, 'utf8'), 'meeting-notes.txt');

      expect(res.status).toBe(201);
      expect(res.body.role).toBe('owner');
      expect(res.body.document.title).toBe('meeting-notes');
      expect(res.body.document.sourceType).toBe('txt');
      expect(res.body.document.contentHtml).toBe(
        '<p>Hello &lt;script&gt;alert("xss")&lt;/script&gt;<br />Second line</p><p>Second paragraph.</p>',
      );
    });

    it('imports .md files with marked and strips disallowed HTML tags/attributes', async () => {
      const { app } = await setupApp();

      const markdown = [
        '# Release Plan',
        '',
        'This has **bold**, *italic*, and > quote.',
        '',
        '> Important note',
        '',
        '- Item one',
        '- Item two',
        '',
        '<script>evil()</script><iframe src="https://evil.test"></iframe>',
        '<p onclick="steal()">Safe text</p>',
      ].join('\n');

      const res = await request(app)
        .post('/api/documents/import')
        .set('X-User-Id', ALEX)
        .field('title', 'Custom MD Title')
        .attach('file', Buffer.from(markdown, 'utf8'), 'plan.md');

      expect(res.status).toBe(201);
      expect(res.body.document.title).toBe('Custom MD Title');
      expect(res.body.document.sourceType).toBe('md');
      const html = res.body.document.contentHtml as string;
      expect(html).toContain('<h1>Release Plan</h1>');
      expect(html).toContain('<strong>bold</strong>');
      expect(html).toContain('<em>italic</em>');
      expect(html).toContain('<blockquote>');
      expect(html).toContain('<ul>');
      expect(html).toContain('<li>Item one</li>');
      expect(html).toContain('<p>Safe text</p>');
      expect(html).not.toContain('<script');
      expect(html).not.toContain('<iframe');
      expect(html).not.toContain('onclick');
    });

    it('imports .docx files using mammoth and sanitizes output', async () => {
      const { app } = await setupApp();

      const doc = new Document({
        sections: [
          {
            children: [
              new Paragraph({
                text: 'Quarterly Review',
                heading: HeadingLevel.HEADING_1,
              }),
              new Paragraph({
                children: [
                  new TextRun('Summary with '),
                  new TextRun({ text: 'strong emphasis', bold: true }),
                  new TextRun(' and '),
                  new TextRun({ text: 'italics', italics: true }),
                  new TextRun('.'),
                ],
              }),
            ],
          },
        ],
      });
      const docxBuffer = await Packer.toBuffer(doc);

      const res = await request(app)
        .post('/api/documents/import')
        .set('X-User-Id', PRIYA)
        .attach('file', docxBuffer, 'quarterly-review.docx');

      expect(res.status).toBe(201);
      expect(res.body.document.title).toBe('quarterly-review');
      expect(res.body.document.sourceType).toBe('docx');
      const html = res.body.document.contentHtml as string;
      expect(html).toContain('<h1>Quarterly Review</h1>');
      expect(html).toContain('<strong>strong emphasis</strong>');
      expect(html).toContain('<em>italics</em>');
    });

    it('returns clear 400, 413, and 415 errors for invalid imports', async () => {
      const { app } = await setupApp();

      // 400: missing file
      const missingRes = await request(app)
        .post('/api/documents/import')
        .set('X-User-Id', SAMIKSHA);
      expect(missingRes.status).toBe(400);
      expect(missingRes.body.error.code).toBe('MISSING_FILE');

      // 400: empty file
      const emptyRes = await request(app)
        .post('/api/documents/import')
        .set('X-User-Id', SAMIKSHA)
        .attach('file', Buffer.alloc(0), 'empty.txt');
      expect(emptyRes.status).toBe(400);
      expect(emptyRes.body.error.code).toBe('EMPTY_FILE');

      // 400: corrupt .docx
      const corruptDocxRes = await request(app)
        .post('/api/documents/import')
        .set('X-User-Id', SAMIKSHA)
        .attach('file', Buffer.from('not-a-zip-docx'), 'broken.docx');
      expect(corruptDocxRes.status).toBe(400);
      expect(corruptDocxRes.body.error.code).toBe('IMPORT_PARSE_ERROR');

      // 415: unsupported extension
      const unsupportedRes = await request(app)
        .post('/api/documents/import')
        .set('X-User-Id', SAMIKSHA)
        .attach('file', Buffer.from('%PDF-1.4'), 'report.pdf');
      expect(unsupportedRes.status).toBe(415);
      expect(unsupportedRes.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');

      // 413: file larger than 5 MB
      const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 1, 'a');
      const oversizedRes = await request(app)
        .post('/api/documents/import')
        .set('X-User-Id', SAMIKSHA)
        .attach('file', oversizedBuffer, 'huge.txt');
      expect(oversizedRes.status).toBe(413);
      expect(oversizedRes.body.error.code).toBe('FILE_TOO_LARGE');
    });
  });

  describe('Static Frontend Serving & SPA Fallback', () => {
    it('serves dist/ static assets and SPA fallback for non-/api routes while keeping /api 404 JSON', async () => {
      const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajaia-static-'));
      tempDirsToRemove.push(staticDir);
      fs.writeFileSync(
        path.join(staticDir, 'index.html'),
        '<!doctype html><html><body><div id="root">Ajaia SPA</div></body></html>',
      );

      const store = await initDatabase(':memory:');
      storesToClose.push(store);
      const app = createApp(store, { staticDir });

      const rootRes = await request(app).get('/');
      expect(rootRes.status).toBe(200);
      expect(rootRes.text).toContain('Ajaia SPA');

      const spaRes = await request(app).get('/documents/doc-welcome-spec');
      expect(spaRes.status).toBe(200);
      expect(spaRes.text).toContain('Ajaia SPA');

      const apiNotFoundRes = await request(app).get('/api/does-not-exist');
      expect(apiNotFoundRes.status).toBe(404);
      expect(apiNotFoundRes.body.error.code).toBe('NOT_FOUND');
    });
  });
});
