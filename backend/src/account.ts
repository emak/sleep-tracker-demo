import { Router } from 'express';
import { queryAll, queryOne, run, SESSION_COLUMNS, type SessionRow } from './db.js';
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
  const user = queryOne<UserRow>(
    'SELECT id, email, timezone, created_at FROM users WHERE id = ? AND deleted_at IS NULL',
    req.userId!,
  );
  if (!user) return res.status(404).json({ error: 'Account not found' });

  const sessions = queryAll<SessionRow>(
      `SELECT ${SESSION_COLUMNS}
       FROM sleep_sessions WHERE user_id = ? ORDER BY started_at ASC`,
    req.userId!,
  );

  res.setHeader('Content-Disposition', `attachment; filename="sleep-tracker-export-${user.id}.json"`);
  res.json({
    exported_at: new Date().toISOString(),
    user,
    sleep_sessions: sessions,
  });
});

accountRouter.delete('/', (req, res) => {
  // foreign_keys = ON + ON DELETE CASCADE handles session deletion
  const result = run('DELETE FROM users WHERE id = ?', req.userId!);
  if (result.changes === 0) return res.status(404).json({ error: 'Account not found' });
  res.status(204).send();
});
