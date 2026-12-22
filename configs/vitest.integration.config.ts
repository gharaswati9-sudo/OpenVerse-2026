import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig({
  root,
  resolve: {
    alias: {
      "@": path.resolve(root, "src"),
      "server-only": path.resolve(root, "tests/mocks/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    fileParallelism: false,
    // Integration tests may run against a remote/disposable test database where
    // each round trip adds latency, so allow generous per-test time.
    testTimeout: 180_000,
    hookTimeout: 60_000,
    passWithNoTests: false,
  },
});
