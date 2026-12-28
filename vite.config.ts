import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    rolldownOptions: { input: ['index.html', 'gnashers.html'] },
    // rapier3d-compat inlines its WASM, so one large chunk is expected.
    chunkSizeWarningLimit: 4000,
  },
  test: {
    passWithNoTests: true,
  },
});
