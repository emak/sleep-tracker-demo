import { readToken } from './auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface SleepSession {
  id: string;
  started_at: string;
  ended_at: string;
  quality_rating: number | null;
  notes: string | null;
  source: string;
  created_at: string;
}

export interface DailySummary {
  date: string;
  total_minutes: number;
  sessions: number;
  avg_quality: number | null;
}

export interface AuthResponse {
  token: string;
  user: { id: string; email: string };
}

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'ApiError';
  }
}

/** The request never reached the API (offline, DNS, CORS, connection refused). */
class NetworkError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'NetworkError';
  }
}

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, init);
  } catch (err) {
    throw new NetworkError(`Could not reach the sleep-tracker API at ${API_URL}`, { cause: err });
  }
}

async function readJson(res: Response): Promise<unknown> {
  if (!res.headers.get('content-type')?.includes('application/json')) return null;
  try {
    return await res.json();
  } catch (err) {
    throw new ApiError(res.status, `API returned a malformed JSON body for HTTP ${res.status}`, {
      cause: err,
    });
  }
}

function errorMessage(body: unknown, status: number): string {
  const error = typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : undefined;
  return typeof error === 'string' && error !== '' ? error : `HTTP ${status}`;
}

/** Builds the error for a non-2xx response; the status must survive an unreadable body. */
async function responseError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await readJson(res);
  } catch {
    // Unreadable body: fall back to the status-derived message.
  }
  return new ApiError(res.status, errorMessage(body, res.status));
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = readToken();
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await send(path, { ...init, headers });
  if (!res.ok) throw await responseError(res);
  if (res.status === 204) return undefined as T;
  return (await readJson(res)) as T;
}

export const api = {
  register: (email: string, password: string, timezone?: string) =>
    request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, timezone }),
    }),
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  listSessions: () => request<{ sessions: SleepSession[] }>('/sessions'),
  createSession: (input: {
    started_at: string;
    ended_at: string;
    quality_rating?: number;
    notes?: string;
  }) =>
    request<{ session: SleepSession }>('/sessions', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  deleteSession: (id: string) =>
    request<void>(`/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  summary: (days = 14) =>
    request<{ days: number; summary: DailySummary[] }>(`/summary?days=${days}`),
  exportData: async () => {
    const token = readToken();
    const res = await send('/account/export', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw await responseError(res);
    try {
      return await res.blob();
    } catch (err) {
      throw new ApiError(res.status, 'Export download was interrupted', { cause: err });
    }
  },
  deleteAccount: () => request<void>('/account', { method: 'DELETE' }),
};

export { ApiError, NetworkError };
