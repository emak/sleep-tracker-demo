import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import db from './db.js';
import { requireAuth } from './auth.js';
import { HttpError } from './errors.js';
import './types.js';

export const sessionsRouter = Router();
sessionsRouter.use(requireAuth);

const createSchema = z.object({
  started_at: z.string().datetime({ offset: true }),
  ended_at: z.string().datetime({ offset: true }),
  quality_rating: z.number().int().min(1).max(5).optional(),
  notes: z.string().max(1000).optional(),
});

interface SessionRow {
  id: string;
  started_at: string;
  ended_at: string;
  quality_rating: number | null;
  notes: string | null;
  source: string;
  created_at: string;
}

sessionsRouter.get('/', (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, started_at, ended_at, quality_rating, notes, source, created_at
       FROM sleep_sessions
       WHERE user_id = ?
       ORDER BY started_at DESC
       LIMIT 365`,
    )
    .all(req.userId!) as unknown as SessionRow[];
  res.json({ sessions: rows });
});

sessionsRouter.post('/', (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
  }
  const { started_at, ended_at, quality_rating, notes } = parsed.data;
  if (new Date(ended_at).getTime() <= new Date(started_at).getTime()) {
    return res.status(400).json({ error: 'ended_at must be after started_at' });
  }

  const id = randomUUID();
  db.prepare(
    `INSERT INTO sleep_sessions (id, user_id, started_at, ended_at, quality_rating, notes, source)
     VALUES (?, ?, ?, ?, ?, ?, 'manual')`,
  ).run(id, req.userId!, started_at, ended_at, quality_rating ?? null, notes ?? null);

  const created = db
    .prepare(
      `SELECT id, started_at, ended_at, quality_rating, notes, source, created_at
       FROM sleep_sessions WHERE id = ?`,
    )
    .get(id) as unknown as SessionRow | undefined;
  if (!created) {
    throw new HttpError(500, `Session ${id} was not persisted`);
  }
  res.status(201).json({ session: created });
});

sessionsRouter.get('/:id', (req, res) => {
  const row = db
    .prepare(
      `SELECT id, started_at, ended_at, quality_rating, notes, source, created_at
       FROM sleep_sessions
       WHERE id = ? AND user_id = ?`,
    )
    .get(req.params.id, req.userId!) as unknown as SessionRow | undefined;
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json({ session: row });
});

sessionsRouter.delete('/:id', (req, res) => {
  const result = db
    .prepare('DELETE FROM sleep_sessions WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.userId!);
  if (result.changes === 0) return res.status(404).json({ error: 'Not found' });
  res.status(204).send();
});
