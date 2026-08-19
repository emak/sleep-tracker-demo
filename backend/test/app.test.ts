import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { app } from './helpers.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('app wiring', () => {
  it('serves an unauthenticated health check', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('sends CORS headers for the configured origin', async () => {
    const res = await request(app).get('/health').set('Origin', 'http://localhost:3000');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });

  it('404s an unknown route', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
  });

  it('routes body-parser failures through the shared error handler', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(app)
      .post('/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"email": ');

    // The handler collapses every error to 500; express itself would have
    // reported the malformed body as a 400.
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
    expect(logged).toHaveBeenCalled();
  });
});
