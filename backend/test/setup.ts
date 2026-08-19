import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vitest';

// db.ts reads DB_PATH when it is first imported, so point it at a throwaway
// database before any test module pulls it in.
const dir = mkdtempSync(join(tmpdir(), 'sleep-tracker-test-'));
process.env.DB_PATH = join(dir, 'test.db');
process.env.JWT_SECRET = 'test-secret';

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});
