import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ApiError, api } from '../src/lib/api';

const API_URL = 'http://localhost:4000';

interface FetchCall {
  url: string;
  init: RequestInit;
}

let fetchMock: Mock<(url: string, init?: RequestInit) => Promise<Response>>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function respondWith(response: Response): void {
  fetchMock.mockResolvedValueOnce(response);
}

function lastCall(): FetchCall {
  const call = fetchMock.mock.calls.at(-1);
  if (!call) throw new Error('fetch was never called');
  return { url: call[0], init: call[1] ?? {} };
}

function headerOf(call: FetchCall, name: string): string | null {
  return new Headers(call.init.headers).get(name);
}

beforeEach(() => {
  fetchMock = vi.fn(() => Promise.resolve(jsonResponse({})));
  vi.stubGlobal('fetch', fetchMock);
});

describe('request plumbing', () => {
  it('always sends JSON content type and no auth header when signed out', async () => {
    await api.listSessions();

    expect(lastCall().url).toBe(`${API_URL}/sessions`);
    expect(headerOf(lastCall(), 'Content-Type')).toBe('application/json');
    expect(headerOf(lastCall(), 'Authorization')).toBeNull();
  });

  it('attaches the stored bearer token', async () => {
    localStorage.setItem('token', 'jwt-123');
    await api.listSessions();
    expect(headerOf(lastCall(), 'Authorization')).toBe('Bearer jwt-123');
  });

  it('parses the JSON body of a successful response', async () => {
    respondWith(jsonResponse({ sessions: [{ id: 'a' }] }));
    await expect(api.listSessions()).resolves.toEqual({ sessions: [{ id: 'a' }] });
  });

  it('resolves to undefined for 204 responses', async () => {
    respondWith(new Response(null, { status: 204 }));
    await expect(api.deleteSession('abc')).resolves.toBeUndefined();
  });

  it('throws ApiError carrying the server error message', async () => {
    respondWith(jsonResponse({ error: 'Invalid credentials' }, 401));

    const error = await api.login('a@example.com', 'nope').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, message: 'Invalid credentials' });
  });

  it('falls back to the status code when the error body is not JSON', async () => {
    respondWith(new Response('<html>502</html>', { status: 502, headers: { 'content-type': 'text/html' } }));

    const error = await api.listSessions().catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 502, message: 'HTTP 502' });
  });

  it('falls back to the status code when the JSON body has no error field', async () => {
    respondWith(jsonResponse({ detail: 'nope' }, 400));

    const error = await api.listSessions().catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 400, message: 'HTTP 400' });
  });
});

describe('endpoints', () => {
  it('registers with an optional timezone', async () => {
    await api.register('a@example.com', 'password123', 'Europe/Berlin');

    expect(lastCall().url).toBe(`${API_URL}/auth/register`);
    expect(lastCall().init.method).toBe('POST');
    expect(JSON.parse(lastCall().init.body as string)).toEqual({
      email: 'a@example.com',
      password: 'password123',
      timezone: 'Europe/Berlin',
    });
  });

  it('logs in', async () => {
    await api.login('a@example.com', 'password123');

    expect(lastCall().url).toBe(`${API_URL}/auth/login`);
    expect(JSON.parse(lastCall().init.body as string)).toEqual({
      email: 'a@example.com',
      password: 'password123',
    });
  });

  it('creates a session', async () => {
    const input = {
      started_at: '2024-05-01T22:00:00Z',
      ended_at: '2024-05-02T06:00:00Z',
      quality_rating: 4,
      notes: 'ok',
    };
    await api.createSession(input);

    expect(lastCall().url).toBe(`${API_URL}/sessions`);
    expect(lastCall().init.method).toBe('POST');
    expect(JSON.parse(lastCall().init.body as string)).toEqual(input);
  });

  it('deletes a session by id', async () => {
    respondWith(new Response(null, { status: 204 }));
    await api.deleteSession('session-1');

    expect(lastCall().url).toBe(`${API_URL}/sessions/session-1`);
    expect(lastCall().init.method).toBe('DELETE');
  });

  it('requests 14 summary days by default and honours an override', async () => {
    await api.summary();
    expect(lastCall().url).toBe(`${API_URL}/summary?days=14`);

    await api.summary(30);
    expect(lastCall().url).toBe(`${API_URL}/summary?days=30`);
  });

  it('deletes the account', async () => {
    respondWith(new Response(null, { status: 204 }));
    await api.deleteAccount();

    expect(lastCall().url).toBe(`${API_URL}/account`);
    expect(lastCall().init.method).toBe('DELETE');
  });
});

describe('exportData', () => {
  it('returns the response blob and authenticates when a token is stored', async () => {
    localStorage.setItem('token', 'jwt-123');
    respondWith(new Response('{"user":{}}', { status: 200, headers: { 'content-type': 'application/json' } }));

    const blob = await api.exportData();

    expect(await blob.text()).toBe('{"user":{}}');
    expect(lastCall().url).toBe(`${API_URL}/account/export`);
    expect(headerOf(lastCall(), 'Authorization')).toBe('Bearer jwt-123');
  });

  it('omits the auth header when no token is stored', async () => {
    respondWith(new Response('{}', { status: 200 }));
    await api.exportData();
    expect(headerOf(lastCall(), 'Authorization')).toBeNull();
  });

  it('throws ApiError on a failed export', async () => {
    respondWith(new Response('nope', { status: 401 }));

    const error = await api.exportData().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, message: 'HTTP 401' });
  });
});
