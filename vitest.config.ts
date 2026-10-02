import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@meeting-memory/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
      '@meeting-memory/context-engine': path.resolve(
        __dirname,
        'packages/context-engine/src/index.ts',
      ),
      '@meeting-memory/transcription': path.resolve(
        __dirname,
        'packages/transcription/src/index.ts',
      ),
      '@meeting-memory/intelligence': path.resolve(__dirname, 'packages/intelligence/src/index.ts'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.test.ts', '**/*.test.tsx'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/tests/e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/**', 'dist/**', '**/*.d.ts', '**/*.test.{ts,tsx}'],
    },
  },
});
