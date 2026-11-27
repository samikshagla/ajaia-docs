import { Router } from 'express';
import type { DatabaseStore } from '../db.js';
import type { User } from '../types.js';

interface UserRow {
  [key: string]: string;
  id: string;
  name: string;
  email: string;
  avatar_color: string;
  created_at: string;
}

export function createUsersRouter(store: DatabaseStore): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const rows = store.all<UserRow>(
      `SELECT id, name, email, avatar_color, created_at
       FROM users
       ORDER BY name ASC`,
    );

    const users: User[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      avatarColor: row.avatar_color,
      createdAt: row.created_at,
    }));

    res.json({ users });
  });

  return router;
}
