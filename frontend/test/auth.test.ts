import { describe, expect, it, vi } from 'vitest';
import { clearSession, getUser, hasToken, saveSession } from '../src/lib/auth';

const user = { id: 'u1', email: 'a@example.com' };

describe('saveSession / clearSession', () => {
  it('round-trips the token and user', () => {
    saveSession('jwt-123', user);

    expect(localStorage.getItem('token')).toBe('jwt-123');
    expect(getUser()).toEqual(user);
    expect(hasToken()).toBe(true);
  });

  it('removes both keys', () => {
    saveSession('jwt-123', user);
    clearSession();

    expect(localStorage.getItem('token')).toBeNull();
    expect(getUser()).toBeNull();
    expect(hasToken()).toBe(false);
  });

  it('is idempotent when there is nothing stored', () => {
    expect(() => clearSession()).not.toThrow();
    expect(hasToken()).toBe(false);
  });
});

describe('getUser', () => {
  it('returns null when nothing is stored', () => {
    expect(getUser()).toBeNull();
  });

  it('returns null for a corrupted entry instead of throwing', () => {
    localStorage.setItem('user', 'not-json');
    expect(getUser()).toBeNull();
  });

  it('returns null during server rendering', () => {
    saveSession('jwt-123', user);
    vi.stubGlobal('window', undefined);
    expect(getUser()).toBeNull();
  });
});

describe('hasToken', () => {
  it('is false for an empty token string', () => {
    localStorage.setItem('token', '');
    expect(hasToken()).toBe(false);
  });

  it('is false during server rendering', () => {
    saveSession('jwt-123', user);
    vi.stubGlobal('window', undefined);
    expect(hasToken()).toBe(false);
  });
});
