import { defineConfig, devices } from "@playwright/test";

const testPort = Number(process.env.MLSELECTOR_TEST_PORT ?? 5187);
const apiTarget = process.env.MLSELECTOR_API_TARGET ?? "http://127.0.0.1:8002";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: `http://127.0.0.1:${testPort}`, trace: "retain-on-failure", ...devices["Desktop Chrome"] },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${testPort} --strictPort`,
    url: `http://127.0.0.1:${testPort}`,
    reuseExistingServer: false,
    env: { MLSELECTOR_TEST_PORT: String(testPort), MLSELECTOR_API_TARGET: apiTarget },
    timeout: 30000,
  },
});
