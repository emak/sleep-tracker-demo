import { ApiError, NetworkError } from './api';
import { SessionStorageError } from './auth';

/**
 * Message to show the user. Errors we did not anticipate are logged so they are
 * still diagnosable instead of collapsing into a generic string.
 */
export function describeError(err: unknown, fallback: string): string {
  if (err instanceof ApiError || err instanceof NetworkError || err instanceof SessionStorageError) {
    return err.message;
  }
  console.error(`${fallback}:`, err);
  return err instanceof Error ? `${fallback}: ${err.message}` : fallback;
}

export function isUnauthorized(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401;
}
