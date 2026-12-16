import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 4173);
const base = "/Sudoku/";

const chromeGl = {
  args: ["--use-gl=angle", "--use-angle=swiftshader"],
};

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
  },
  projects: [
    {
      name: "desktop-chrome",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: chromeGl,
      },
    },
    {
      name: "iphone-13",
      use: {
        ...devices["iPhone 13"],
      },
    },
    {
      name: "pixel-7",
      use: {
        ...devices["Pixel 7"],
        launchOptions: chromeGl,
      },
    },
  ],
  webServer: {
    command: `npm run build && npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}${base}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
