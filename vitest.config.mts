import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for pure logic in src/lib (no database, no network).
// Run with `npm test`. Database rule tests are separate: `npm run test:db` (local only).
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    // Several sessions often use the PC at once, and slow tests then passed the usual 5 seconds with nothing wrong.
    // A stuck test still fails.
    testTimeout: 30_000,
  },
});
