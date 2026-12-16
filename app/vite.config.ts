import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // GitHub Pages project site: https://<user>.github.io/Sudoku/
  base: "/Sudoku/",
  plugins: [react()],
  // Keep the WASM binaries as separate fetched assets. The backend picks
  // SIMD / threaded variants at runtime via setWasmPaths (see tensorflow.ts).
  build: {
    assetsInlineLimit: 0,
  },
  server: {
    port: 3000,
    strictPort: true,
  },
  preview: {
    port: 3000,
    strictPort: true,
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/setupTests.ts",
    // Playwright specs live in e2e/ and run via `npm run test:e2e`.
    exclude: ["e2e/**", "node_modules/**", "dist/**"],
  },
});
