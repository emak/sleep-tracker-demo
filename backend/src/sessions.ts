import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { queryAll, queryOne, run, SESSION_COLUMNS, type SessionRow } from './db.js';
import { requireAuth } from './auth.js';
import { validateBody } from './validation.js';
import './types.js';

export const sessionsRouter = Router();
sessionsRouter.use(requireAuth);

const createSchema = z.object({
  started_at: z.string().datetime({ offset: true }),
  ended_at: z.string().datetime({ offset: true }),
  quality_rating: z.number().int().min(1).max(5).optional(),
  notes: z.string().max(1000).optional(),
});

sessionsRouter.get('/', (req, res) => {
  const rows = queryAll<SessionRow>(
      `SELECT ${SESSION_COLUMNS}
       FROM sleep_sessions
       WHERE user_id = ?
       ORDER BY started_at DESC
       LIMIT 365`,
    req.userId!,
  );
  res.json({ sessions: rows });
});

sessionsRouter.post('/', (req, res) => {
  const parsed = validateBody(createSchema, req.body, res);
  if (!parsed) return;
  const { started_at, ended_at, quality_rating, notes } = parsed;
  if (new Date(ended_at).getTime() <= new Date(started_at).getTime()) {
    return res.status(400).json({ error: 'ended_at must be after started_at' });
  }

  const id = randomUUID();
  run(
    `INSERT INTO sleep_sessions (id, user_id, started_at, ended_at, quality_rating, notes, source)
     VALUES (?, ?, ?, ?, ?, ?, 'manual')`,
    id,
    req.userId!,
    started_at,
    ended_at,
    quality_rating ?? null,
    notes ?? null,
  );

  const created = queryOne<SessionRow>(
      `SELECT ${SESSION_COLUMNS}
       FROM sleep_sessions WHERE id = ?`,
    id,
  )!;
  res.status(201).json({ session: created });
});

sessionsRouter.get('/:id', (req, res) => {
  const row = queryOne<SessionRow>(
      `SELECT ${SESSION_COLUMNS}
       FROM sleep_sessions
       WHERE id = ? AND user_id = ?`,
    req.params.id,
    req.userId!,
  );
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json({ session: row });
});

sessionsRouter.delete('/:id', (req, res) => {
  const result = run(
    'DELETE FROM sleep_sessions WHERE id = ? AND user_id = ?',
    req.params.id,
    req.userId!,
  );
  if (result.changes === 0) return res.status(404).json({ error: 'Not found' });
  res.status(204).send();
});
