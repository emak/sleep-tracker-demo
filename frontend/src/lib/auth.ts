export interface StoredUser {
  id: string;
  email: string;
}

export function saveSession(token: string, user: StoredUser) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

export function getUser(): StoredUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('user');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredUser;
  } catch {
    return null;
  }
}

export function hasToken(): boolean {
  if (typeof window === 'undefined') return false;
  return !!localStorage.getItem('token');
}
