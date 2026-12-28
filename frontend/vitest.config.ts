import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: { environment: "jsdom", environmentOptions: { jsdom: { url: "http://localhost:2909" } }, include: ["tests/**/*.test.{ts,tsx}"] },
});
