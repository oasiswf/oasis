import { defineConfig, devices } from "@playwright/test";

/**
 * E2E runs the real app against a local Anvil chain with chain ID 99901 (an Elysium
 * simulation), real Oasis contracts and wagmi's mock connector backed by Anvil's
 * unlocked dev account. Transactions are genuine contract calls.
 */
const PORT = 3100;
export const E2E_RPC = "http://127.0.0.1:8546";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 25_000 },
  retries: 0,
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    viewport: { width: 1360, height: 900 },
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1360, height: 900 },
        // PW_CHANNEL=chrome uses the locally installed Google Chrome instead of a downloaded build.
        ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
      },
    },
  ],
  webServer: {
    // Production build: no hot reload, closest to what ships. NEXT_PUBLIC_E2E is baked into this build only.
    command: `pnpm next build && pnpm next start --port ${PORT}`,
    url: `http://localhost:${PORT}/api/auth/session`,
    reuseExistingServer: false,
    timeout: 400_000,
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      NEXT_PUBLIC_E2E: "1",
      NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
      NEXT_PUBLIC_ELYSIUM_RPC_URL: E2E_RPC,
      OASIS_LOCAL_STORE: "true",
      OASIS_LOCAL_STORE_PATH: ".data/e2e-store.json",
      HYPE_PRICE_API_URL: "disabled",
      SESSION_SECRET: "e2e-only-session-secret-0123456789abcdef",
      ADMIN_WALLETS: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
    },
  },
});
