import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` throws outside the React server build; unit tests run server code directly.
      "server-only": fileURLToPath(new URL("./src/test/empty-module.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    environment: "node",
    env: { TZ: "America/New_York" }, // proves no code depends on the machine time zone
    coverage: { provider: "v8", include: ["src/lib/**", "src/server/**"], reporter: ["text", "html"] },
  },
});
