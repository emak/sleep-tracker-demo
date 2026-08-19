import { beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import db from '../src/db.js';
import { app, insertSession, registerUser, resetDb, type TestUser } from './helpers.js';

let user: TestUser;
let auth: string;

beforeEach(async () => {
  resetDb();
  user = await registerUser({ email: 'exporter@example.com' });
  auth = `Bearer ${user.token}`;
});

describe('GET /account/export', () => {
  it('exports the account and its sessions oldest-first as an attachment', async () => {
    insertSession(user.id, { started_at: '2024-05-03T22:00:00Z', ended_at: '2024-05-04T06:00:00Z' });
    insertSession(user.id, { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z', quality_rating: 2, notes: 'restless' });

    const res = await request(app).get('/account/export').set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="sleep-tracker-export-${user.id}.json"`,
    );
    expect(res.body.user).toEqual({
      id: user.id,
      email: 'exporter@example.com',
      timezone: 'UTC',
      created_at: expect.any(String),
    });
    expect(res.body.exported_at).toEqual(expect.any(String));
    expect(res.body.sleep_sessions.map((s: { started_at: string }) => s.started_at)).toEqual([
      '2024-05-01T22:00:00Z',
      '2024-05-03T22:00:00Z',
    ]);
    expect(res.body.sleep_sessions[0]).toMatchObject({ quality_rating: 2, notes: 'restless', source: 'manual' });
  });

  it('does not leak the password hash', async () => {
    const res = await request(app).get('/account/export').set('Authorization', auth);
    expect(JSON.stringify(res.body)).not.toContain('$2');
  });

  it('excludes other users\' sessions', async () => {
    const other = await registerUser();
    insertSession(other.id, { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z' });

    const res = await request(app).get('/account/export').set('Authorization', auth);
    expect(res.body.sleep_sessions).toEqual([]);
  });

  it('404s when the token refers to a user that no longer exists', async () => {
    const token = jwt.sign({ sub: 'ghost-user' }, 'test-secret');
    const res = await request(app).get('/account/export').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Account not found');
  });
});

describe('DELETE /account', () => {
  it('hard-deletes the user and cascades to sessions', async () => {
    insertSession(user.id, { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z' });

    const res = await request(app).delete('/account').set('Authorization', auth);
    expect(res.status).toBe(204);

    const remainingUsers = db.prepare('SELECT COUNT(*) AS n FROM users WHERE id = ?').get(user.id) as unknown as { n: number };
    const remainingSessions = db.prepare('SELECT COUNT(*) AS n FROM sleep_sessions WHERE user_id = ?').get(user.id) as unknown as { n: number };
    expect(remainingUsers.n).toBe(0);
    expect(remainingSessions.n).toBe(0);
  });

  it('leaves other accounts untouched', async () => {
    const other = await registerUser();
    insertSession(other.id, { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z' });

    await request(app).delete('/account').set('Authorization', auth);

    const kept = await request(app).get('/sessions').set('Authorization', `Bearer ${other.token}`);
    expect(kept.body.sessions).toHaveLength(1);
  });

  it('404s when the account is already gone', async () => {
    await request(app).delete('/account').set('Authorization', auth);
    const res = await request(app).delete('/account').set('Authorization', auth);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Account not found');
  });

  it('frees the email for re-registration', async () => {
    await request(app).delete('/account').set('Authorization', auth);
    const res = await request(app).post('/auth/register').send({ email: 'exporter@example.com', password: 'password123' });
    expect(res.status).toBe(201);
  });
});
