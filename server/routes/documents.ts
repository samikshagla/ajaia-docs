import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { DatabaseStore } from '../db.js';
import { requireUser } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import type {
  DocumentListItem,
  DocumentRecord,
  DocumentRole,
  DocumentShareItem,
  ShareRole,
  SourceType,
  User,
} from '../types.js';
import {
  convertImportedFileToHtml,
  deriveTitleFromFilename,
  getImportSourceType,
  MAX_IMPORT_BYTES,
} from '../utils/importer.js';
import { sanitizeDocumentHtml } from '../utils/sanitize.js';

interface DocumentRow {
  [key: string]: string;
  id: string;
  title: string;
  content_html: string;
  owner_id: string;
  owner_name: string;
  source_type: string;
  created_at: string;
  updated_at: string;
}

interface SharedDocumentRow extends DocumentRow {
  share_role: string;
}

interface ShareRow {
  [key: string]: string;
  user_id: string;
  name: string;
  email: string;
  avatar_color: string;
  role: string;
  created_at: string;
}

const createDocumentSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty.').max(200, 'Title is too long.').optional(),
  contentHtml: z.string().max(2_000_000, 'Document content is too large.').optional(),
});

const updateDocumentSchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty.').max(200, 'Title is too long.').optional(),
    contentHtml: z.string().max(2_000_000, 'Document content is too large.').optional(),
  })
  .refine((data) => data.title !== undefined || data.contentHtml !== undefined, {
    message: 'At least one of title or contentHtml must be provided.',
  });

const upsertShareSchema = z.object({
  userId: z.string().trim().min(1, 'User ID is required.'),
  role: z.enum(['viewer', 'editor']),
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMPORT_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const sourceType = getImportSourceType(file.originalname);
    if (!sourceType) {
      cb(
        new HttpError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Unsupported file type. Only .txt, .md, and .docx files are allowed.',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

function mapDocument(row: DocumentRow): DocumentRecord {
  return {
    id: row.id,
    title: row.title,
    contentHtml: row.content_html,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    sourceType: row.source_type as SourceType,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getDocumentShares(store: DatabaseStore, documentId: string): DocumentShareItem[] {
  const shareRows = store.all<ShareRow>(
    `SELECT ds.user_id, u.name, u.email, u.avatar_color, ds.role, ds.created_at
     FROM document_shares ds
     JOIN users u ON u.id = ds.user_id
     WHERE ds.document_id = ?
     ORDER BY u.name ASC`,
    [documentId],
  );

  return shareRows.map((share) => ({
    userId: share.user_id,
    name: share.name,
    email: share.email,
    avatarColor: share.avatar_color,
    role: share.role as ShareRole,
    createdAt: share.created_at,
  }));
}

function insertDocument(
  store: DatabaseStore,
  params: { title: string; contentHtml: string; owner: User; sourceType: SourceType },
): DocumentRecord {
  const id = `doc-${randomUUID()}`;
  const now = new Date().toISOString();

  store.run(
    `INSERT INTO documents (id, title, content_html, owner_id, source_type, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, params.title, params.contentHtml, params.owner.id, params.sourceType, now, now],
  );

  return {
    id,
    title: params.title,
    contentHtml: params.contentHtml,
    ownerId: params.owner.id,
    ownerName: params.owner.name,
    sourceType: params.sourceType,
    createdAt: now,
    updatedAt: now,
  };
}

function getDocumentWithRole(
  store: DatabaseStore,
  documentId: string,
  userId: string,
): { row: DocumentRow; role: DocumentRole } {
  const row = store.get<DocumentRow>(
    `SELECT d.id, d.title, d.content_html, d.owner_id, u.name AS owner_name,
            d.source_type, d.created_at, d.updated_at
     FROM documents d
     JOIN users u ON u.id = d.owner_id
     WHERE d.id = ?`,
    [documentId],
  );

  if (!row) {
    throw new HttpError(404, 'NOT_FOUND', 'Document not found.');
  }

  if (row.owner_id === userId) {
    return { row, role: 'owner' };
  }

  const share = store.get<{ role: string }>(
    `SELECT role
     FROM document_shares
     WHERE document_id = ? AND user_id = ?`,
    [documentId, userId],
  );

  if (!share) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this document.');
  }

  return { row, role: share.role as ShareRole };
}

export function createDocumentsRouter(store: DatabaseStore): Router {
  const router = Router();
  router.use(requireUser(store));

  router.get('/', (req, res) => {
    const userId = req.currentUser!.id;

    const ownedRows = store.all<DocumentRow>(
      `SELECT d.id, d.title, d.content_html, d.owner_id, u.name AS owner_name,
              d.source_type, d.created_at, d.updated_at
       FROM documents d
       JOIN users u ON u.id = d.owner_id
       WHERE d.owner_id = ?
       ORDER BY d.updated_at DESC`,
      [userId],
    );

    const sharedRows = store.all<SharedDocumentRow>(
      `SELECT d.id, d.title, d.content_html, d.owner_id, u.name AS owner_name,
              d.source_type, d.created_at, d.updated_at, ds.role AS share_role
       FROM document_shares ds
       JOIN documents d ON d.id = ds.document_id
       JOIN users u ON u.id = d.owner_id
       WHERE ds.user_id = ?
       ORDER BY d.updated_at DESC`,
      [userId],
    );

    const owned: DocumentListItem[] = ownedRows.map((row) => ({
      ...mapDocument(row),
      role: 'owner',
    }));

    const shared: DocumentListItem[] = sharedRows.map((row) => ({
      ...mapDocument(row),
      role: row.share_role as ShareRole,
    }));

    res.json({ owned, shared });
  });

  router.post('/', (req, res) => {
    const parsed = createDocumentSchema.parse(req.body ?? {});
    const title = parsed.title ?? 'Untitled Document';
    const contentHtml =
      parsed.contentHtml !== undefined ? sanitizeDocumentHtml(parsed.contentHtml) : '<p></p>';

    const document = insertDocument(store, {
      title,
      contentHtml,
      owner: req.currentUser!,
      sourceType: 'created',
    });

    res.status(201).json({ document, role: 'owner' as DocumentRole });
  });

  router.post(
    '/import',
    upload.single('file'),
    asyncHandler(async (req, res) => {
      if (!req.file) {
        throw new HttpError(400, 'MISSING_FILE', 'No file uploaded. Expected multipart field "file".');
      }

      const sourceType = getImportSourceType(req.file.originalname);
      if (!sourceType) {
        throw new HttpError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Unsupported file type. Only .txt, .md, and .docx files are allowed.',
        );
      }

      const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      if (rawTitle.length > 200) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Title is too long.');
      }

      const contentHtml = await convertImportedFileToHtml(req.file.buffer, sourceType);
      const title = rawTitle.length > 0 ? rawTitle : deriveTitleFromFilename(req.file.originalname);

      const document = insertDocument(store, {
        title,
        contentHtml,
        owner: req.currentUser!,
        sourceType,
      });

      res.status(201).json({ document, role: 'owner' as DocumentRole });
    }),
  );

  router.get('/:id', (req, res) => {
    const { row, role } = getDocumentWithRole(store, req.params.id, req.currentUser!.id);
    const document = mapDocument(row);

    if (role === 'owner') {
      const shares = getDocumentShares(store, document.id);
      res.json({ document, role, shares });
      return;
    }

    res.json({ document, role });
  });

  router.patch('/:id', (req, res) => {
    const parsed = updateDocumentSchema.parse(req.body ?? {});
    const { row, role } = getDocumentWithRole(store, req.params.id, req.currentUser!.id);

    if (role !== 'owner' && role !== 'editor') {
      throw new HttpError(403, 'FORBIDDEN', 'Viewers cannot edit this document.');
    }

    const nextTitle = parsed.title ?? row.title;
    const nextContentHtml =
      parsed.contentHtml !== undefined ? sanitizeDocumentHtml(parsed.contentHtml) : row.content_html;
    const updatedAt = new Date().toISOString();

    store.run(
      `UPDATE documents
       SET title = ?, content_html = ?, updated_at = ?
       WHERE id = ?`,
      [nextTitle, nextContentHtml, updatedAt, row.id],
    );

    const document: DocumentRecord = {
      ...mapDocument(row),
      title: nextTitle,
      contentHtml: nextContentHtml,
      updatedAt,
    };

    res.json({ document, role });
  });

  router.delete('/:id', (req, res) => {
    const { row, role } = getDocumentWithRole(store, req.params.id, req.currentUser!.id);

    if (role !== 'owner') {
      throw new HttpError(403, 'FORBIDDEN', 'Only the document owner can delete it.');
    }

    store.run('DELETE FROM documents WHERE id = ?', [row.id]);
    res.status(204).send();
  });

  router.put('/:id/shares', (req, res) => {
    const parsed = upsertShareSchema.parse(req.body ?? {});
    const { row, role } = getDocumentWithRole(store, req.params.id, req.currentUser!.id);

    if (role !== 'owner') {
      throw new HttpError(403, 'FORBIDDEN', 'Only the document owner can manage sharing.');
    }

    if (parsed.userId === row.owner_id) {
      throw new HttpError(400, 'INVALID_SHARE_TARGET', 'Cannot share a document with its owner.');
    }

    const targetUser = store.get<{ id: string }>('SELECT id FROM users WHERE id = ?', [parsed.userId]);
    if (!targetUser) {
      throw new HttpError(404, 'USER_NOT_FOUND', 'Target user not found.');
    }

    const now = new Date().toISOString();
    store.run(
      `INSERT INTO document_shares (document_id, user_id, role, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(document_id, user_id) DO UPDATE SET role = excluded.role`,
      [row.id, parsed.userId, parsed.role, now],
    );

    res.json({ shares: getDocumentShares(store, row.id) });
  });

  router.delete('/:id/shares/:userId', (req, res) => {
    const { row, role } = getDocumentWithRole(store, req.params.id, req.currentUser!.id);

    if (role !== 'owner') {
      throw new HttpError(403, 'FORBIDDEN', 'Only the document owner can manage sharing.');
    }

    const result = store.run(
      `DELETE FROM document_shares
       WHERE document_id = ? AND user_id = ?`,
      [row.id, req.params.userId],
    );

    if (result.changes === 0) {
      throw new HttpError(404, 'SHARE_NOT_FOUND', 'Share entry not found.');
    }

    res.json({ shares: getDocumentShares(store, row.id) });
  });

  return router;
}
