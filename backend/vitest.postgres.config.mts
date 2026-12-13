import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    passWithNoTests: false,
    fileParallelism: false,
    include: ['tests/postgres/**/*.test.ts']
  }
});
