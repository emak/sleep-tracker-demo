import { beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app, registerUser, resetDb } from './helpers.js';

const JWT_SECRET = 'test-secret';

describe('POST /auth/register', () => {
  beforeEach(resetDb);

  it('creates an account and returns a usable token', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'Sleeper@Example.com', password: 'password123', timezone: 'Europe/Berlin' });

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({ id: expect.any(String), email: 'sleeper@example.com' });

    const payload = jwt.verify(res.body.token, JWT_SECRET) as { sub: string };
    expect(payload.sub).toBe(res.body.user.id);

    const sessions = await request(app).get('/sessions').set('Authorization', `Bearer ${res.body.token}`);
    expect(sessions.status).toBe(200);
  });

  it('never returns the password hash', async () => {
    const res = await request(app).post('/auth/register').send({ email: 'a@example.com', password: 'password123' });
    expect(JSON.stringify(res.body)).not.toContain('$2');
  });

  it.each([
    ['a malformed email', { email: 'not-an-email', password: 'password123' }],
    ['a password under 8 characters', { email: 'a@example.com', password: 'short' }],
    ['a missing password', { email: 'a@example.com' }],
    ['a missing email', { password: 'password123' }],
    ['an over-long timezone', { email: 'a@example.com', password: 'password123', timezone: 'z'.repeat(65) }],
  ])('rejects %s with 400', async (_label, body) => {
    const res = await request(app).post('/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid input');
  });

  it('rejects a duplicate email regardless of casing', async () => {
    await registerUser({ email: 'dupe@example.com' });
    const res = await request(app).post('/auth/register').send({ email: 'DUPE@example.com', password: 'password123' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Email already registered');
  });
});

describe('POST /auth/login', () => {
  beforeEach(resetDb);

  it('returns a token for correct credentials, matching case-insensitively', async () => {
    const user = await registerUser({ email: 'login@example.com' });
    const res = await request(app).post('/auth/login').send({ email: 'LOGIN@example.com', password: user.password });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: user.id, email: 'login@example.com' });
    expect((jwt.verify(res.body.token, JWT_SECRET) as { sub: string }).sub).toBe(user.id);
  });

  it('rejects a wrong password without revealing whether the account exists', async () => {
    const user = await registerUser();
    const wrongPassword = await request(app).post('/auth/login').send({ email: user.email, password: 'wrong-password' });
    const unknownEmail = await request(app).post('/auth/login').send({ email: 'nobody@example.com', password: 'password123' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error).toBe('Invalid credentials');
  });

  it('rejects invalid input with 400', async () => {
    const res = await request(app).post('/auth/login').send({ email: 'nope', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid input');
  });
});

describe('requireAuth', () => {
  beforeEach(resetDb);

  it.each([
    ['no Authorization header', undefined, 'Missing token'],
    ['a non-Bearer scheme', 'Basic dXNlcjpwYXNz', 'Missing token'],
    ['a malformed token', 'Bearer not-a-jwt', 'Invalid token'],
    ['a token signed with another secret', `Bearer ${jwt.sign({ sub: 'u1' }, 'other-secret')}`, 'Invalid token'],
    ['an expired token', `Bearer ${jwt.sign({ sub: 'u1' }, JWT_SECRET, { expiresIn: -10 })}`, 'Invalid token'],
    ['a token without a subject', `Bearer ${jwt.sign({ foo: 'bar' }, JWT_SECRET)}`, 'Invalid token'],
  ])('rejects %s', async (_label, header, error) => {
    const req = request(app).get('/sessions');
    if (header) req.set('Authorization', header);
    const res = await req;
    expect(res.status).toBe(401);
    expect(res.body.error).toBe(error);
  });

  it('guards every authenticated route', async () => {
    const routes: Array<[string, string]> = [
      ['get', '/sessions'],
      ['post', '/sessions'],
      ['get', '/sessions/some-id'],
      ['delete', '/sessions/some-id'],
      ['get', '/summary'],
      ['get', '/account/export'],
      ['delete', '/account'],
    ];
    for (const [method, path] of routes) {
      const res = await (request(app) as unknown as Record<string, (p: string) => request.Test>)[method](path);
      expect(res.status, `${method.toUpperCase()} ${path}`).toBe(401);
    }
  });

  it('accepts a token whose subject does not exist, but scopes it to no data', async () => {
    const token = jwt.sign({ sub: 'ghost-user' }, JWT_SECRET);
    const res = await request(app).get('/sessions').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.sessions).toEqual([]);
  });
});
