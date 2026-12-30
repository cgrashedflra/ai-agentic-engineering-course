import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createReadUrl,
  createStagingUploadUrl,
  isStorageConfigured,
  localStoragePort,
  storageDriver,
  verifyLocalRead,
  verifyLocalUpload,
} from "./storage";

const keys = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_ENDPOINT",
  "STORAGE_DRIVER",
  "LOCAL_STORAGE_DIR",
  "BETTER_AUTH_SECRET",
] as const;

const original = new Map(keys.map((key) => [key, process.env[key]]));
const tempDirs: string[] = [];

function clearStorageEnv(): void {
  for (const key of keys) {
    delete process.env[key];
  }
}

function setStorageEnv(): void {
  clearStorageEnv();
  process.env.R2_ACCOUNT_ID = "test-account";
  process.env.R2_ACCESS_KEY_ID = "test-access-key";
  process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";
  process.env.R2_BUCKET_NAME = "test-bucket";
  process.env.BETTER_AUTH_SECRET = "test-secret-with-at-least-32-characters!!";
}

async function setLocalEnv(): Promise<string> {
  clearStorageEnv();
  const dir = await mkdtemp(join(tmpdir(), "reviewit-storage-"));
  tempDirs.push(dir);
  process.env.LOCAL_STORAGE_DIR = dir;
  process.env.BETTER_AUTH_SECRET = "test-secret-with-at-least-32-characters!!";
  return dir;
}

function paramsFrom(pathWithQuery: string): URLSearchParams {
  return new URL(pathWithQuery, "http://localhost:3000").searchParams;
}

afterEach(async () => {
  clearStorageEnv();
  for (const key of keys) {
    const value = original.get(key);
    if (value !== undefined) {
      process.env[key] = value;
    }
  }
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

describe("storageDriver", () => {
  // covers: AC-8
  it("falls back to local files when no choice and no bucket values are set", () => {
    clearStorageEnv();
    expect(storageDriver()).toBe("local");
    expect(isStorageConfigured()).toBe(true);
  });

  // covers: AC-8
  it("picks cloud storage when every bucket value is set and no choice is made", () => {
    setStorageEnv();
    expect(storageDriver()).toBe("s3");
    expect(isStorageConfigured()).toBe(true);
  });

  // covers: AC-8
  it("honors an explicit choice over the values that are present", () => {
    setStorageEnv();
    process.env.STORAGE_DRIVER = "local";
    expect(storageDriver()).toBe("local");

    clearStorageEnv();
    process.env.STORAGE_DRIVER = "s3";
    expect(storageDriver()).toBe("s3");
    expect(isStorageConfigured()).toBe(false);
  });

  // covers: AC-8
  it("needs every bucket value before cloud uploads can start", () => {
    setStorageEnv();
    process.env.STORAGE_DRIVER = "s3";

    delete process.env.R2_ACCESS_KEY_ID;
    expect(isStorageConfigured()).toBe(false);

    setStorageEnv();
    process.env.STORAGE_DRIVER = "s3";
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
  it("refuses to sign a cloud address when no bucket is named", async () => {
    clearStorageEnv();
    process.env.STORAGE_DRIVER = "s3";
    await expect(
      createStagingUploadUrl({ userId: "user-1", contentType: "image/png", sizeBytes: 10 }),
    ).rejects.toThrow("storage not configured");
  });

  // covers: AC-8
  it("makes a local upload address bound to the key, type, and size when local storage is active", async () => {
    await setLocalEnv();
    const result = await createStagingUploadUrl({
      userId: "user-1",
      contentType: "image/png",
      sizeBytes: 1234,
    });

    expect(result.stagingKey).toMatch(
      /^staging\/user-1\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/,
    );
    expect(result.uploadUrl.startsWith("/api/projects/upload?")).toBe(true);

    const params = paramsFrom(result.uploadUrl);
    const base = {
      key: params.get("key") ?? "",
      contentType: params.get("contentType") ?? "",
      sizeBytes: Number(params.get("sizeBytes")),
      expiresAtMs: Number(params.get("expires")),
      signature: params.get("signature") ?? "",
    };
    expect(base.key).toBe(result.stagingKey);
    expect(base.contentType).toBe("image/png");
    expect(base.sizeBytes).toBe(1234);
    expect(verifyLocalUpload(base)).toBe(true);
    expect(verifyLocalUpload({ ...base, sizeBytes: 9999 })).toBe(false);
    expect(verifyLocalUpload({ ...base, contentType: "image/webp" })).toBe(false);
    expect(verifyLocalUpload({ ...base, nowMs: base.expiresAtMs + 1 })).toBe(false);
  });
});

describe("localStoragePort", () => {
  // covers: AC-8
  it("writes, reads, copies, and deletes image bytes under the local folder", async () => {
    await setLocalEnv();
    const stagingKey = "staging/user-1/11111111-2222-3333-4444-555555555555.png";
    const finalKey = "images/user-1/11111111-2222-3333-4444-555555555555.png";
    const bytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);

    await localStoragePort.writeObjectBytes(stagingKey, bytes);
    expect(await localStoragePort.readObjectBytes(stagingKey)).toEqual(bytes);

    await localStoragePort.copyObject(stagingKey, finalKey, "image/png");
    expect(await localStoragePort.readObjectBytes(finalKey)).toEqual(bytes);

    await localStoragePort.deleteObject(stagingKey);
    expect(await localStoragePort.readObjectBytes(stagingKey)).toBeNull();
    expect(await localStoragePort.readObjectBytes(finalKey)).toEqual(bytes);
  });

  // covers: AC-8
  it("returns nothing for a missing file and refuses keys that escape the folder", async () => {
    await setLocalEnv();
    expect(await localStoragePort.readObjectBytes("images/user-1/missing.png")).toBeNull();

    await expect(localStoragePort.readObjectBytes("../outside.png")).rejects.toThrow(
      "invalid storage key",
    );
    await expect(
      localStoragePort.writeObjectBytes("staging/user-1/../../outside.png", new Uint8Array([1])),
    ).rejects.toThrow("invalid storage key");
  });
});

describe("createReadUrl", () => {
  // covers: AC-8
  it("makes a signed local read address that lasts about a day", async () => {
    await setLocalEnv();
    const key = "images/user-1/11111111-2222-3333-4444-555555555555.png";
    const before = Date.now();
    const result = await createReadUrl(key);
    const after = Date.now();

    expect(result).not.toBeNull();
    expect(result?.startsWith("/api/storage/read?")).toBe(true);
    const params = paramsFrom(result ?? "");
    const expiresAtMs = Number(params.get("expires"));
    expect(expiresAtMs).toBeGreaterThanOrEqual(before + 86_400_000);
    expect(expiresAtMs).toBeLessThanOrEqual(after + 86_400_000);
    expect(
      verifyLocalRead({
        key: params.get("key") ?? "",
        expiresAtMs,
        signature: params.get("signature") ?? "",
      }),
    ).toBe(true);
    expect(
      verifyLocalRead({
        key: "images/user-1/other.png",
        expiresAtMs,
        signature: params.get("signature") ?? "",
      }),
    ).toBe(false);
  });
});
