import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{apps,packages,pipeline}/**/src/**/*.test.{ts,tsx}', 'pipeline/src/**/*.test.ts'],
  },
});
