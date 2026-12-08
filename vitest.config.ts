import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Unit tests run in jsdom with the Taruvi providers mocked (see src/test/setup.ts),
// so no test talks to the real tenant. Run with: npm test
export default defineConfig({
  plugins: [react()],
  define: {
    __TARUVI_SITE_URL__: JSON.stringify("https://example.test"),
    __TARUVI_APP_SLUG__: JSON.stringify("nip_rating_test"),
    __TARUVI_API_KEY__: JSON.stringify("test-key"),
    __TARUVI_APP_TITLE__: JSON.stringify("NIP Rating"),
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
    // @refinedev/mui imports "@mui/material/Box"-style directories, which Node's ESM loader refuses;
    // letting Vite process it resolves them the same way the app build does.
    server: { deps: { inline: [/@refinedev\/mui/] } },
    testTimeout: 15000,
  },
});
