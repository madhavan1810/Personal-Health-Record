import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/*.test.ts', '../../packages/**/*.test.ts', '../../apps/worker/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['lib/**', 'server/**', '../../packages/crypto/src/**', '../../packages/pdf/src/**', '../../apps/worker/src/**'],
      exclude: ['**/*.d.ts', '**/__tests__/**'],
      thresholds: {
        '../../packages/crypto/src/**': {
          statements: 80,
          branches: 80,
          functions: 80,
          lines: 80,
        },
      }
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
      // Resolve monorepo workspace packages directly to their source
      // so Vitest doesn't require a full npm build of each package.
      '@chr/crypto': path.resolve(__dirname, '../../packages/crypto/src/index.ts'),
      '@chr/db': path.resolve(__dirname, '../../packages/db/index.ts'),
    },
  },
});
