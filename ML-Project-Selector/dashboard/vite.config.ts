/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
  plugins: [react()],
  base: "./",
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    setupFiles: ["./src/testSetup.ts"],
  },
  server: {
    port: Number(env.MLSELECTOR_TEST_PORT ?? 5174),
    strictPort: env.MLSELECTOR_TEST_PORT !== undefined,
    proxy: {
      "/api": env.MLSELECTOR_API_TARGET ?? "http://127.0.0.1:8000",
    },
  },
  };
});
