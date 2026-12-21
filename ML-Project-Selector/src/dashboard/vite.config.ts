import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({mode}) => {
  const env = loadEnv(mode, ".", "MLSELECTOR_");
  const apiUrl = env.MLSELECTOR_API_URL || "http://127.0.0.1:8000";
  const proxy = {"/api": {target: apiUrl, changeOrigin: true}};
  return {plugins:[react()], server:{port:5175,strictPort:true,proxy}, preview:{port:5175,strictPort:true,proxy}};
});
