import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["./tests/setup.ts"],
    // Each file gets its own in-memory MongoDB: the first start downloads it.
    hookTimeout: 120_000,
    restoreMocks: true,
  },
});
