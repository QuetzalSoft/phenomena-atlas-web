import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for plain modules. Anything that needs a browser, a page or the map is covered
// by the Playwright suite in tests/e2e instead.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      // The plain modules. Components (.tsx) are covered by the Playwright suite.
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/i18n/test-translator.ts",
        // These run only inside Next.js or React, so the Playwright suite covers them.
        "src/lib/auth/index.ts",
        "src/lib/api/server.ts",
        "src/i18n/request.ts",
        "src/i18n/visitor-locale.ts",
        "src/components/use-dismiss.ts",
      ],
      reporter: ["text-summary", "html", "json-summary"],
      // A ratchet, a point under what the suite reached. Raise it when coverage rises; never
      // lower it to let a change through.
      thresholds: { statements: 91, branches: 91, functions: 91, lines: 91 },
    },
  },
});
