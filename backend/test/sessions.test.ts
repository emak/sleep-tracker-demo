import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, insertSession, registerUser, resetDb, type TestUser } from './helpers.js';

let user: TestUser;
let auth: string;

beforeEach(async () => {
  resetDb();
  user = await registerUser();
  auth = `Bearer ${user.token}`;
});

describe('POST /sessions', () => {
  it('creates a session with manual source and null optional fields', async () => {
    const res = await request(app)
      .post('/sessions')
      .set('Authorization', auth)
      .send({ started_at: '2024-05-01T22:30:00Z', ended_at: '2024-05-02T06:45:00Z' });

    expect(res.status).toBe(201);
    expect(res.body.session).toMatchObject({
      started_at: '2024-05-01T22:30:00Z',
      ended_at: '2024-05-02T06:45:00Z',
      quality_rating: null,
      notes: null,
      source: 'manual',
    });
    expect(res.body.session.id).toEqual(expect.any(String));
    expect(res.body.session.created_at).toEqual(expect.any(String));
  });

  it('persists quality rating and notes', async () => {
    const res = await request(app).post('/sessions').set('Authorization', auth).send({
      started_at: '2024-05-01T22:00:00Z',
      ended_at: '2024-05-02T06:00:00Z',
      quality_rating: 4,
      notes: 'woke up once',
    });

    expect(res.status).toBe(201);
    const fetched = await request(app).get(`/sessions/${res.body.session.id}`).set('Authorization', auth);
    expect(fetched.body.session).toMatchObject({ quality_rating: 4, notes: 'woke up once' });
  });

  it('accepts non-UTC offsets', async () => {
    const res = await request(app)
      .post('/sessions')
      .set('Authorization', auth)
      .send({ started_at: '2024-05-01T23:00:00+02:00', ended_at: '2024-05-02T07:00:00+02:00' });
    expect(res.status).toBe(201);
  });

  it.each([
    ['a missing ended_at', { started_at: '2024-05-01T22:00:00Z' }],
    ['a non-ISO timestamp', { started_at: 'last night', ended_at: '2024-05-02T06:00:00Z' }],
    ['a timestamp without an offset', { started_at: '2024-05-01T22:00:00', ended_at: '2024-05-02T06:00:00' }],
    ['a quality rating above 5', { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z', quality_rating: 6 }],
    ['a quality rating below 1', { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z', quality_rating: 0 }],
    ['a fractional quality rating', { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z', quality_rating: 3.5 }],
    ['notes over 1000 characters', { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z', notes: 'z'.repeat(1001) }],
  ])('rejects %s with 400', async (_label, body) => {
    const res = await request(app).post('/sessions').set('Authorization', auth).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid input');
  });

  it.each([
    ['ended_at before started_at', '2024-05-02T06:00:00Z', '2024-05-01T22:00:00Z'],
    ['ended_at equal to started_at', '2024-05-01T22:00:00Z', '2024-05-01T22:00:00Z'],
  ])('rejects %s', async (_label, started_at, ended_at) => {
    const res = await request(app).post('/sessions').set('Authorization', auth).send({ started_at, ended_at });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('ended_at must be after started_at');
  });

  it('ignores a client-supplied source', async () => {
    const res = await request(app)
      .post('/sessions')
      .set('Authorization', auth)
      .send({ started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z', source: 'healthkit' });
    expect(res.status).toBe(201);
    expect(res.body.session.source).toBe('manual');
  });
});

describe('GET /sessions', () => {
  it('returns only the caller\'s sessions, newest first', async () => {
    const other = await registerUser();
    insertSession(user.id, { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z' });
    insertSession(user.id, { started_at: '2024-05-03T22:00:00Z', ended_at: '2024-05-04T06:00:00Z' });
    insertSession(other.id, { started_at: '2024-05-02T22:00:00Z', ended_at: '2024-05-03T06:00:00Z' });

    const res = await request(app).get('/sessions').set('Authorization', auth);
    expect(res.status).toBe(200);
    expect(res.body.sessions.map((s: { started_at: string }) => s.started_at)).toEqual([
      '2024-05-03T22:00:00Z',
      '2024-05-01T22:00:00Z',
    ]);
  });

  it('returns an empty list for a new account', async () => {
    const res = await request(app).get('/sessions').set('Authorization', auth);
    expect(res.body.sessions).toEqual([]);
  });
});

describe('GET /sessions/:id', () => {
  it('returns the session', async () => {
    const id = insertSession(user.id, {
      started_at: '2024-05-01T22:00:00Z',
      ended_at: '2024-05-02T06:00:00Z',
      quality_rating: 3,
    });
    const res = await request(app).get(`/sessions/${id}`).set('Authorization', auth);
    expect(res.status).toBe(200);
    expect(res.body.session).toMatchObject({ id, quality_rating: 3 });
  });

  it('404s for an unknown id', async () => {
    const res = await request(app).get('/sessions/does-not-exist').set('Authorization', auth);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Not found');
  });

  it('404s for another user\'s session', async () => {
    const other = await registerUser();
    const id = insertSession(other.id, { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z' });
    const res = await request(app).get(`/sessions/${id}`).set('Authorization', auth);
    expect(res.status).toBe(404);
  });
});

describe('DELETE /sessions/:id', () => {
  it('deletes the session once and then 404s', async () => {
    const id = insertSession(user.id, { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z' });

    const first = await request(app).delete(`/sessions/${id}`).set('Authorization', auth);
    expect(first.status).toBe(204);
    const second = await request(app).delete(`/sessions/${id}`).set('Authorization', auth);
    expect(second.status).toBe(404);
  });

  it('cannot delete another user\'s session', async () => {
    const other = await registerUser();
    const id = insertSession(other.id, { started_at: '2024-05-01T22:00:00Z', ended_at: '2024-05-02T06:00:00Z' });

    const res = await request(app).delete(`/sessions/${id}`).set('Authorization', auth);
    expect(res.status).toBe(404);

    const stillThere = await request(app).get(`/sessions/${id}`).set('Authorization', `Bearer ${other.token}`);
    expect(stillThere.status).toBe(200);
  });
});
