import fs from 'node:fs';
import path from 'node:path';
import { createApp } from './app.js';
import { initDatabase } from './db.js';

const PORT = Number(process.env.PORT || 3001);
const DB_PATH = process.env.DB_PATH ?? path.resolve(process.cwd(), 'data', 'ajaia.db');
const STATIC_DIR = path.resolve(process.cwd(), 'dist');

async function start() {
  const store = await initDatabase(DB_PATH);
  const app = createApp(store, { staticDir: STATIC_DIR });

  app.listen(PORT, () => {
    console.log(`Ajaia Docs server listening on http://localhost:${PORT}`);
    console.log(`SQLite database: ${DB_PATH}`);
    if (fs.existsSync(path.join(STATIC_DIR, 'index.html'))) {
      console.log(`Serving built frontend from: ${STATIC_DIR}`);
    }
  });
}

start().catch((err) => {
  console.error('Failed to start Ajaia Docs server:', err);
  process.exit(1);
});
