import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const useLocalStorage = process.env.STORAGE_DRIVER?.trim().toLowerCase() === "local";
const useFakeStorage = !useLocalStorage && !process.env.R2_BUCKET_NAME?.trim();

if (useFakeStorage) {
  process.env.R2_ACCOUNT_ID ??= "test-account";
  process.env.R2_ACCESS_KEY_ID ??= "test-access-key";
  process.env.R2_SECRET_ACCESS_KEY ??= "test-secret-key";
  process.env.R2_BUCKET_NAME ??= "test-bucket";
  process.env.R2_ENDPOINT ??= "http://127.0.0.1:9999";
}
const devServerEnv: Record<string, string> = useLocalStorage
  ? {
      STORAGE_DRIVER: "local",
      LOCAL_STORAGE_DIR:
        process.env.LOCAL_STORAGE_DIR?.trim() || join(tmpdir(), "reviewit-e2e-storage"),
    }
  : useFakeStorage
    ? {
        R2_ACCOUNT_ID: "test-account",
        R2_ACCESS_KEY_ID: "test-access-key",
        R2_SECRET_ACCESS_KEY: "test-secret-key",
        R2_BUCKET_NAME: "test-bucket",
        R2_ENDPOINT: "http://127.0.0.1:9999",
      }
    : {};

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 120_000,
  expect: {
    timeout: 30_000,
  },
  use: {
    baseURL: "http://localhost:3000",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: [
    ...(useFakeStorage
      ? [
          {
            command: "bun e2e/fake-s3-server.mjs",
            port: 9999,
            reuseExistingServer: false,
            timeout: 30_000,
            env: { R2_BUCKET_NAME: "test-bucket" },
          },
        ]
      : []),
    {
      command: "bun run dev",
      url: "http://localhost:3000",
      reuseExistingServer: false,
      timeout: 120_000,
      env: devServerEnv,
    },
  ],
});
