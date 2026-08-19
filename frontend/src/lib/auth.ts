export interface StoredUser {
  id: string;
  email: string;
}

/** Storage can be unavailable (Safari private mode, blocked cookies) — never crash on read. */
function readItem(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch (err) {
    console.error(`Could not read "${key}" from localStorage`, err);
    return null;
  }
}

function removeItem(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch (err) {
    console.error(`Could not remove "${key}" from localStorage`, err);
  }
}

export class SessionStorageError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SessionStorageError';
  }
}

export function saveSession(token: string, user: StoredUser) {
  try {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  } catch (err) {
    // Losing the token means the next request is anonymous — surface it instead
    // of pretending the sign-in succeeded.
    throw new SessionStorageError(
      'Could not save your session. Check that browser storage is enabled.',
      { cause: err },
    );
  }
}

export function clearSession() {
  removeItem('token');
  removeItem('user');
}

export function readToken(): string | null {
  return readItem('token');
}

export function getUser(): StoredUser | null {
  const raw = readItem('user');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as StoredUser).id !== 'string' ||
      typeof (parsed as StoredUser).email !== 'string'
    ) {
      throw new Error('Stored user is not a {id, email} object');
    }
    return parsed as StoredUser;
  } catch (err) {
    console.error('Discarding corrupt stored user', err);
    removeItem('user');
    return null;
  }
}

export function hasToken(): boolean {
  return readToken() !== null;
}
