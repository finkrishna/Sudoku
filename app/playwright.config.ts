import { defineConfig, devices } from "@playwright/test";

const port = 4173;
const base = "/Sudoku/";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "../.scratch/playwright-output",
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 90_000 },
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    headless: true,
    ...devices["Desktop Chrome"],
    launchOptions: {
      args: ["--use-gl=angle", "--use-angle=swiftshader"],
    },
  },
  webServer: {
    command: `npm run build && npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}${base}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
