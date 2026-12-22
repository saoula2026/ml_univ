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
    port: 5174,
    proxy: {
      "/api": env.MLSELECTOR_API_TARGET ?? "http://127.0.0.1:8000",
    },
  },
  };
});
