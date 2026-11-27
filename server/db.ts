import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import initSqlJs, { type Database, type SqlValue } from 'sql.js';

const require = createRequire(import.meta.url);

export type SqlParams = SqlValue[];

export interface DatabaseStore {
  all<T extends object>(sql: string, params?: SqlParams): T[];
  get<T extends object>(sql: string, params?: SqlParams): T | undefined;
  run(sql: string, params?: SqlParams): { changes: number };
  transaction<T>(fn: () => T): T;
  close(): void;
}

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  avatar_color TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content_html TEXT NOT NULL DEFAULT '<p></p>',
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL DEFAULT 'created',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS document_shares (
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('viewer', 'editor')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (document_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_id);
CREATE INDEX IF NOT EXISTS idx_shares_user ON document_shares(user_id);
`;

let sqlJsPromise: Promise<Awaited<ReturnType<typeof initSqlJs>>> | null = null;

function getSqlJs() {
  if (!sqlJsPromise) {
    const sqlDistDir = path.dirname(require.resolve('sql.js'));
    sqlJsPromise = initSqlJs({
      locateFile: (file) => path.join(sqlDistDir, file),
    });
  }
  return sqlJsPromise;
}

function persistDatabase(db: Database, dbPath: string | null): void {
  if (!dbPath || dbPath === ':memory:') {
    return;
  }

  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const data = db.export();
  const tmpPath = `${dbPath}.db-tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(data));
  fs.renameSync(tmpPath, dbPath);
}

function seedIfEmpty(store: DatabaseStore): void {
  const existing = store.get<{ count: number }>('SELECT COUNT(*) AS count FROM users');
  if (existing && existing.count > 0) {
    return;
  }

  const now = new Date().toISOString();

  store.transaction(() => {
    const users = [
      {
        id: 'user-samiksha',
        name: 'Samiksha',
        email: 'samiksha@ajaia.dev',
        avatarColor: '#4F46E5',
      },
      {
        id: 'user-alex',
        name: 'Alex',
        email: 'alex@ajaia.dev',
        avatarColor: '#0D9488',
      },
      {
        id: 'user-priya',
        name: 'Priya',
        email: 'priya@ajaia.dev',
        avatarColor: '#D97706',
      },
    ];

    for (const user of users) {
      store.run(
        `INSERT INTO users (id, name, email, avatar_color, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [user.id, user.name, user.email, user.avatarColor, now],
      );
    }

    const docs = [
      {
        id: 'doc-welcome-spec',
        title: 'Ajaia Docs — Q4 Product Spec',
        ownerId: 'user-samiksha',
        contentHtml: [
          '<h1>Ajaia Docs — Q4 Product Spec</h1>',
          '<p>Welcome to <strong>Ajaia Docs</strong>, a lightweight collaborative document workspace.</p>',
          '<h2>Core Capabilities</h2>',
          '<ul>',
          '<li>Rich-text editing with <strong>Bold</strong>, <em>Italic</em>, <u>Underline</u>, headings, and lists.</li>',
          '<li>Import existing <strong>.txt</strong>, <strong>.md</strong>, and <strong>.docx</strong> files into editable docs.</li>',
          '<li>Granular <strong>Owner</strong>, <strong>Editor</strong>, and <strong>Viewer</strong> access control.</li>',
          '</ul>',
          '<h3>Try Role Switching</h3>',
          '<p>Use the Account Switcher in the header to switch between <em>Samiksha</em> (Owner), <em>Alex</em> (Editor), and <em>Priya</em> (Viewer).</p>',
        ].join(''),
      },
      {
        id: 'doc-onboarding-checklist',
        title: 'Engineering Onboarding Checklist',
        ownerId: 'user-alex',
        contentHtml: [
          '<h1>Engineering Onboarding Checklist</h1>',
          '<p>Complete these steps during your first week on the team:</p>',
          '<ol>',
          '<li>Verify Node.js v20+ and npm are installed locally.</li>',
          '<li>Review <code>ARCHITECTURE.md</code> for persistence and API tradeoffs.</li>',
          '<li>Run the automated integration test suite before opening a PR.</li>',
          '</ol>',
        ].join(''),
      },
    ];

    for (const doc of docs) {
      store.run(
        `INSERT INTO documents (id, title, content_html, owner_id, source_type, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'created', ?, ?)`,
        [doc.id, doc.title, doc.contentHtml, doc.ownerId, now, now],
      );
    }

    // Share doc 1 with Alex (editor) and Priya (viewer); share doc 2 with Samiksha (viewer)
    store.run(
      `INSERT INTO document_shares (document_id, user_id, role, created_at)
       VALUES (?, ?, ?, ?)`,
      ['doc-welcome-spec', 'user-alex', 'editor', now],
    );
    store.run(
      `INSERT INTO document_shares (document_id, user_id, role, created_at)
       VALUES (?, ?, ?, ?)`,
      ['doc-welcome-spec', 'user-priya', 'viewer', now],
    );
    store.run(
      `INSERT INTO document_shares (document_id, user_id, role, created_at)
       VALUES (?, ?, ?, ?)`,
      ['doc-onboarding-checklist', 'user-samiksha', 'viewer', now],
    );
  });
}

export async function initDatabase(
  dbPath: string | null = path.resolve(process.cwd(), 'data', 'ajaia.db'),
): Promise<DatabaseStore> {
  const SQL = await getSqlJs();

  let db: Database;
  if (dbPath && dbPath !== ':memory:' && fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.exec(SCHEMA_SQL);

  let inTransaction = false;

  const store: DatabaseStore = {
    all<T extends object>(sql: string, params: SqlParams = []): T[] {
      const stmt = db.prepare(sql);
      try {
        if (params.length > 0) {
          stmt.bind(params);
        }
        const rows: T[] = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject() as unknown as T);
        }
        return rows;
      } finally {
        stmt.free();
      }
    },

    get<T extends object>(sql: string, params: SqlParams = []): T | undefined {
      const rows = store.all<T>(sql, params);
      return rows[0];
    },

    run(sql: string, params: SqlParams = []): { changes: number } {
      db.run(sql, params);
      const changes = db.getRowsModified();
      if (!inTransaction) {
        persistDatabase(db, dbPath);
      }
      return { changes };
    },

    transaction<T>(fn: () => T): T {
      if (inTransaction) {
        return fn();
      }
      inTransaction = true;
      db.run('BEGIN TRANSACTION');
      try {
        const result = fn();
        db.run('COMMIT');
        persistDatabase(db, dbPath);
        return result;
      } catch (err) {
        try {
          db.run('ROLLBACK');
        } catch {
          // Ignore rollback error if transaction already closed
        }
        throw err;
      } finally {
        inTransaction = false;
      }
    },

    close(): void {
      db.close();
    },
  };

  seedIfEmpty(store);

  return store;
}
