import type { RequestHandler } from 'express';
import type { DatabaseStore } from '../db.js';
import type { User } from '../types.js';
import { HttpError } from './error.js';

declare global {
  namespace Express {
    interface Request {
      currentUser?: User;
    }
  }
}

interface UserRow {
  [key: string]: string;
  id: string;
  name: string;
  email: string;
  avatar_color: string;
  created_at: string;
}

export function requireUser(store: DatabaseStore): RequestHandler {
  return (req, _res, next) => {
    const userId = req.header('x-user-id')?.trim();
    if (!userId) {
      next(new HttpError(401, 'UNAUTHORIZED', 'Missing X-User-Id header.'));
      return;
    }

    const row = store.get<UserRow>(
      `SELECT id, name, email, avatar_color, created_at
       FROM users
       WHERE id = ?`,
      [userId],
    );

    if (!row) {
      next(new HttpError(401, 'UNAUTHORIZED', `Unknown user "${userId}".`));
      return;
    }

    req.currentUser = {
      id: row.id,
      name: row.name,
      email: row.email,
      avatarColor: row.avatar_color,
      createdAt: row.created_at,
    };
    next();
  };
}
