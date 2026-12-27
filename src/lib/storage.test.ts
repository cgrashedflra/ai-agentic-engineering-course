import { afterEach, describe, expect, it } from "vitest";
import { createStagingUploadUrl, isStorageConfigured } from "./storage";

const keys = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_ENDPOINT",
] as const;

const original = new Map(keys.map((key) => [key, process.env[key]]));

function clearStorageEnv(): void {
  for (const key of keys) {
    delete process.env[key];
  }
}

function setStorageEnv(): void {
  process.env.R2_ACCOUNT_ID = "test-account";
  process.env.R2_ACCESS_KEY_ID = "test-access-key";
  process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";
  process.env.R2_BUCKET_NAME = "test-bucket";
  delete process.env.R2_ENDPOINT;
}

afterEach(() => {
  clearStorageEnv();
  for (const key of keys) {
    const value = original.get(key);
    if (value !== undefined) {
      process.env[key] = value;
    }
  }
});

describe("isStorageConfigured", () => {
  // covers: AC-8
  it("needs every storage value before uploads can start", () => {
    clearStorageEnv();
    expect(isStorageConfigured()).toBe(false);

    setStorageEnv();
    expect(isStorageConfigured()).toBe(true);

    delete process.env.R2_ACCESS_KEY_ID;
    expect(isStorageConfigured()).toBe(false);

    setStorageEnv();
    process.env.R2_BUCKET_NAME = "   ";
    expect(isStorageConfigured()).toBe(false);
  });
});

describe("createStagingUploadUrl", () => {
  // covers: AC-8
  it("makes a staging key bound to the sharer and a signed address that lasts five minutes", async () => {
    setStorageEnv();
    const before = Date.now();
    const result = await createStagingUploadUrl({
      userId: "user-1",
      contentType: "image/png",
      sizeBytes: 1234,
    });
    const after = Date.now();

    expect(result.stagingKey).toMatch(
      /^staging\/user-1\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/,
    );
    expect(result.uploadUrl).toContain(result.stagingKey);
    expect(result.uploadUrl).toContain("X-Amz-Expires=300");
    expect(result.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 300_000);
    expect(result.expiresAt.getTime()).toBeLessThanOrEqual(after + 300_000);
  });

  // covers: AC-8
  it("uses the ending that matches the claimed type for jpeg and webp", async () => {
    setStorageEnv();
    const jpeg = await createStagingUploadUrl({
      userId: "user-2",
      contentType: "image/jpeg",
      sizeBytes: 10,
    });
    expect(jpeg.stagingKey).toMatch(/^staging\/user-2\/.+\.jpg$/);

    const webp = await createStagingUploadUrl({
      userId: "user-2",
      contentType: "image/webp",
      sizeBytes: 10,
    });
    expect(webp.stagingKey).toMatch(/^staging\/user-2\/.+\.webp$/);
    expect(webp.stagingKey).not.toBe(jpeg.stagingKey);
  });

  // covers: AC-8
  it("refuses to sign an address when no bucket is named", async () => {
    clearStorageEnv();
    await expect(
      createStagingUploadUrl({ userId: "user-1", contentType: "image/png", sizeBytes: 10 }),
    ).rejects.toThrow("storage not configured");
  });
});
