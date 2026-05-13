import { Router } from 'express';
import db from './db.js';
import { requireAuth } from './auth.js';
import './types.js';

export const accountRouter = Router();
accountRouter.use(requireAuth);

interface UserRow {
  id: string;
  email: string;
  timezone: string;
  created_at: string;
}

accountRouter.get('/export', (req, res) => {
  const user = db
    .prepare('SELECT id, email, timezone, created_at FROM users WHERE id = ? AND deleted_at IS NULL')
    .get(req.userId!) as unknown as UserRow | undefined;
  if (!user) return res.status(404).json({ error: 'Account not found' });

  const sessions = db
    .prepare(
      `SELECT id, started_at, ended_at, quality_rating, notes, source, created_at
       FROM sleep_sessions WHERE user_id = ? ORDER BY started_at ASC`,
    )
    .all(req.userId!) as unknown as Array<Record<string, unknown>>;

  res.setHeader('Content-Disposition', `attachment; filename="sleep-tracker-export-${user.id}.json"`);
  res.json({
    exported_at: new Date().toISOString(),
    user,
    sleep_sessions: sessions,
  });
});

accountRouter.delete('/', (req, res) => {
  // foreign_keys = ON + ON DELETE CASCADE handles session deletion
  const result = db.prepare('DELETE FROM users WHERE id = ?').run(req.userId!);
  if (result.changes === 0) return res.status(404).json({ error: 'Account not found' });
  res.status(204).send();
});
