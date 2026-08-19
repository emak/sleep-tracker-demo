import { defineConfig } from 'vitest/config';

// Before Node 23.4 (22.13 on the LTS line) node:sqlite is only available with
// --experimental-sqlite, which the worker processes need explicitly.
const sqliteArgv = process.getBuiltinModule?.('node:sqlite') ? [] : ['--experimental-sqlite'];

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    setupFiles: ['./test/setup.ts'],
    // Each test file gets its own process, and therefore its own SQLite file.
    pool: 'forks',
    poolOptions: { forks: { execArgv: sqliteArgv } },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/types.ts', 'src/index.ts'],
    },
  },
});
