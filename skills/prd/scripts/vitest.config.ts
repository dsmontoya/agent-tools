import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["__tests__/**/*.test.ts"],
    environment: "node",
    pool: "forks",
    coverage: {
      provider: "v8",
      // projectRoot makes lcov SF: paths repo-root-relative, so the scanner
      // (which runs from the repo root) can resolve them.
      reporter: [["lcov", { projectRoot: "../../.." }], ["text"]],
      reportsDirectory: "./coverage",
      include: ["**/*.ts"],
      exclude: ["__tests__/**", "vitest.config.ts", "lib/types.ts"],
    },
  },
});
