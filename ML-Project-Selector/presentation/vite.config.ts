import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative base so the built dashboard works from any static folder / file host.
  base: "./",
  server: {
    proxy: {
      // The FastAPI upload API runs locally on :8000.
      "/api": "http://127.0.0.1:8000",
    },
  },
});
