import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// `npm test`        -> fast tests, AI disabled (no API calls, no cost)
// `npm run golden`  -> runs the golden set against the real model, reading keys from .env.local
export default defineConfig(({ mode }) => ({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    // The on-disk module cache went stale on Windows and failed every suite; the suite is fast without it.
    fsModuleCache: false,
    include: ["tests/**/*.test.ts"],
    env:
      mode === "golden"
        ? { ...loadEnv("development", process.cwd(), ""), DISABLE_AI: "false", GOLDEN_AI: "1" }
        : { DISABLE_AI: "true" },
  },
}));
