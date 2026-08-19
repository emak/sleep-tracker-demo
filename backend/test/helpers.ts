import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import db from '../src/db.js';

export const app = createApp();

export function resetDb(): void {
  db.exec('DELETE FROM sleep_sessions');
  db.exec('DELETE FROM users');
}

export interface TestUser {
  id: string;
  email: string;
  password: string;
  token: string;
}

let emailCounter = 0;

export async function registerUser(overrides: { email?: string; password?: string } = {}): Promise<TestUser> {
  const email = overrides.email ?? `user${++emailCounter}@example.com`;
  const password = overrides.password ?? 'password123';
  const res = await request(app).post('/auth/register').send({ email, password });
  if (res.status !== 201) {
    throw new Error(`registerUser failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { id: res.body.user.id, email: res.body.user.email, password, token: res.body.token };
}

export function insertSession(
  userId: string,
  session: {
    started_at: string;
    ended_at: string;
    quality_rating?: number | null;
    notes?: string | null;
    source?: string;
  },
): string {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO sleep_sessions (id, user_id, started_at, ended_at, quality_rating, notes, source)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    userId,
    session.started_at,
    session.ended_at,
    session.quality_rating ?? null,
    session.notes ?? null,
    session.source ?? 'manual',
  );
  return id;
}

/** ISO timestamp `daysAgo` days before now, at the given UTC hour. */
export function isoDaysAgo(daysAgo: number, hourUtc = 0, minuteUtc = 0): string {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  d.setUTCHours(hourUtc, minuteUtc, 0, 0);
  return d.toISOString();
}
