import { getToken } from '@/lib/auth';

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
  constructor(public status: number, message: string) {
    super(message);
  }
}

function authHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return headers;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = authHeaders(init.headers);
  headers.set('Content-Type', 'application/json');

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (res.status === 204) return undefined as T;

  const body = res.headers.get('content-type')?.includes('application/json') ? await res.json() : null;
  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`);
  }
  return body as T;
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
    request<void>(`/sessions/${id}`, { method: 'DELETE' }),
  summary: (days = 14) =>
    request<{ days: number; summary: DailySummary[] }>(`/summary?days=${days}`),
  exportData: async () => {
    const res = await fetch(`${API_URL}/account/export`, {
      headers: authHeaders(),
    });
    if (!res.ok) throw new ApiError(res.status, `HTTP ${res.status}`);
    return res.blob();
  },
  deleteAccount: () => request<void>('/account', { method: 'DELETE' }),
};

export { ApiError };
