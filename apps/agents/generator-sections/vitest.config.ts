import { defineConfig } from 'vitest/config';

// Standalone vitest config so discovery doesn't inherit a parent workspace config. This is a
// standalone ESM package (run via tsx / imported by the api worker as a built bundle) — no
// decorators, no swc needed — so this uses vitest's default *.test.ts / *.spec.ts discovery,
// scoped to src/ (the planner unit tests are plain `*.test.ts`).
export default defineConfig({
  test: {
    include: ['src/**/*.{test,spec}.ts'],
    environment: 'node',
  },
});
