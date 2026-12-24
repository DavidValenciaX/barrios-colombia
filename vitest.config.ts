import { defineConfig } from 'vitest/config';

// Kept apart from vite.config.ts so the tests do not run the static page plugin.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    // Files that need a DOM opt in with a "@vitest-environment happy-dom" comment.
    environment: 'node',
    environmentOptions: { happyDOM: { url: 'http://localhost/' } },
    restoreMocks: true,
    unstubGlobals: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'scripts/**/*.ts'],
      // Needs a real browser and only writes a picture.
      exclude: ['scripts/og-image.ts'],
      reporter: ['text', 'html', 'lcov'],
      thresholds: { statements: 95, branches: 90, functions: 95, lines: 95 },
    },
  },
});
