import fs from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import type { DatabaseStore } from './db.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { createDocumentsRouter } from './routes/documents.js';
import { createUsersRouter } from './routes/users.js';

export interface CreateAppOptions {
  staticDir?: string;
}

export function createApp(store: DatabaseStore, options: CreateAppOptions = {}): Express {
  const app = express();

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/users', createUsersRouter(store));
  app.use('/api/documents', createDocumentsRouter(store));

  app.use('/api', notFoundHandler);

  const staticDir = options.staticDir ?? path.resolve(process.cwd(), 'dist');
  const indexHtmlPath = path.join(staticDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(staticDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.use(errorHandler);

  return app;
}
