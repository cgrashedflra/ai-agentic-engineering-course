import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { imageExtensionForContentType, type ImageContentType } from "./projects-shared";

export type StoragePort = {
  readObjectBytes: (key: string) => Promise<Uint8Array | null>;
  copyObject: (sourceKey: string, destinationKey: string, contentType: string) => Promise<void>;
  deleteObject: (key: string) => Promise<void>;
};

export type StorageDriver = "local" | "s3";

const UPLOAD_TTL_MS = 300_000;
const READ_TTL_MS = 86_400_000;

function bucketName(): string | null {
  return process.env.R2_BUCKET_NAME?.trim() || null;
}

function isCloudStorageConfigured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      bucketName(),
  );
}

/**
 * Picks the storage backend for this run.
 * `STORAGE_DRIVER=local` always means files on this machine.
 * `STORAGE_DRIVER=s3` always means the S3 compatible bucket (Cloudflare R2 here).
 * With no value set, the bucket wins when its values are present and local files
 * are the fallback, so a fresh machine works with no storage setup at all.
 */
export function storageDriver(): StorageDriver {
  const wanted = process.env.STORAGE_DRIVER?.trim().toLowerCase();
  if (wanted === "local") {
    return "local";
  }
  if (wanted === "s3") {
    return "s3";
  }
  return isCloudStorageConfigured() ? "s3" : "local";
}

export function isStorageConfigured(): boolean {
  if (storageDriver() === "local") {
    return true;
  }
  return isCloudStorageConfigured();
}

export function localStorageDir(): string {
  const wanted = process.env.LOCAL_STORAGE_DIR?.trim();
  return wanted ? path.resolve(wanted) : path.join(process.cwd(), "storage");
}

function localObjectPath(key: string): string {
  const segments = key.split("/");
  const valid = segments.every(
    (segment) =>
      /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(segment) && segment !== "." && segment !== "..",
  );
  if (!valid) {
    throw new Error("invalid storage key");
  }
  const root = localStorageDir();
  const resolved = path.resolve(root, ...segments);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error("invalid storage key");
  }
  return resolved;
}

async function writeLocalObject(key: string, bytes: Uint8Array): Promise<void> {
  const target = localObjectPath(key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

export const localStoragePort: StoragePort & {
  writeObjectBytes: (key: string, bytes: Uint8Array) => Promise<void>;
} = {
  async writeObjectBytes(key, bytes) {
    await writeLocalObject(key, bytes);
  },
  async readObjectBytes(key) {
    const target = localObjectPath(key);
    try {
      return new Uint8Array(await readFile(target));
    } catch (error) {
      if ((error as { code?: string }).code === "ENOENT") {
        return null;
      }
      throw error;
    }
  },
  async copyObject(sourceKey, destinationKey) {
    const source = localObjectPath(sourceKey);
    const destination = localObjectPath(destinationKey);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(source, destination);
  },
  async deleteObject(key) {
    await rm(localObjectPath(key), { force: true });
  },
};

function signingSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error("storage signing secret not configured");
  }
  return secret;
}

function signLocalPayload(payload: string): string {
  return createHmac("sha256", signingSecret()).update(payload, "utf8").digest("base64url");
}

function signaturesMatch(expected: string, provided: string): boolean {
  const expectedBytes = Buffer.from(expected, "utf8");
  const providedBytes = Buffer.from(provided, "utf8");
  return (
    expectedBytes.length === providedBytes.length && timingSafeEqual(expectedBytes, providedBytes)
  );
}

export function createLocalUploadPath(input: {
  key: string;
  contentType: string;
  sizeBytes: number;
  expiresAtMs: number;
}): string {
  const signature = signLocalPayload(
    `upload:${input.key}:${input.contentType}:${input.sizeBytes}:${input.expiresAtMs}`,
  );
  const params = new URLSearchParams({
    key: input.key,
    contentType: input.contentType,
    sizeBytes: String(input.sizeBytes),
    expires: String(input.expiresAtMs),
    signature,
  });
  return `/api/projects/upload?${params.toString()}`;
}

export function verifyLocalUpload(input: {
  key: string;
  contentType: string;
  sizeBytes: number;
  expiresAtMs: number;
  signature: string;
  nowMs?: number;
}): boolean {
  const now = input.nowMs ?? Date.now();
  if (!Number.isInteger(input.expiresAtMs) || input.expiresAtMs <= now) {
    return false;
  }
  const expected = signLocalPayload(
    `upload:${input.key}:${input.contentType}:${input.sizeBytes}:${input.expiresAtMs}`,
  );
  return signaturesMatch(expected, input.signature);
}

export function createLocalReadPath(key: string, expiresAtMs: number): string {
  const signature = signLocalPayload(`read:${key}:${expiresAtMs}`);
  const params = new URLSearchParams({
    key,
    expires: String(expiresAtMs),
    signature,
  });
  return `/api/storage/read?${params.toString()}`;
}

export function verifyLocalRead(input: {
  key: string;
  expiresAtMs: number;
  signature: string;
  nowMs?: number;
}): boolean {
  const now = input.nowMs ?? Date.now();
  if (!Number.isInteger(input.expiresAtMs) || input.expiresAtMs <= now) {
    return false;
  }
  const expected = signLocalPayload(`read:${input.key}:${input.expiresAtMs}`);
  return signaturesMatch(expected, input.signature);
}

function endpoint(): string {
  const override = process.env.R2_ENDPOINT?.trim();
  if (override) {
    return override;
  }
  return `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
}

let cachedClient: S3Client | null = null;

function s3Client(): S3Client {
  if (cachedClient) {
    return cachedClient;
  }
  cachedClient = new S3Client({
    region: "auto",
    endpoint: endpoint(),
    forcePathStyle: Boolean(process.env.R2_ENDPOINT?.trim()),
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    },
  });
  return cachedClient;
}

export async function createStagingUploadUrl(input: {
  userId: string;
  contentType: ImageContentType;
  sizeBytes: number;
}): Promise<{ uploadUrl: string; stagingKey: string; expiresAt: Date }> {
  const extension = imageExtensionForContentType(input.contentType) ?? "png";
  const stagingKey = `staging/${input.userId}/${randomUUID()}.${extension}`;
  const expiresAt = new Date(Date.now() + UPLOAD_TTL_MS);

  if (storageDriver() === "local") {
    return {
      uploadUrl: createLocalUploadPath({
        key: stagingKey,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
        expiresAtMs: expiresAt.getTime(),
      }),
      stagingKey,
      expiresAt,
    };
  }

  const bucket = bucketName();
  if (!bucket) {
    throw new Error("storage not configured");
  }
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: stagingKey,
    ContentType: input.contentType,
    ContentLength: input.sizeBytes,
  });
  const uploadUrl = await getSignedUrl(s3Client(), command, { expiresIn: 300 });
  return {
    uploadUrl,
    stagingKey,
    expiresAt,
  };
}

export async function createReadUrl(key: string): Promise<string | null> {
  if (storageDriver() === "local") {
    return createLocalReadPath(key, Date.now() + READ_TTL_MS);
  }
  const bucket = bucketName();
  if (!bucket || !isCloudStorageConfigured()) {
    return null;
  }
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  return await getSignedUrl(s3Client(), command, { expiresIn: 86_400 });
}

export function activeStoragePort(): StoragePort {
  return storageDriver() === "local" ? localStoragePort : r2StoragePort;
}

export const r2StoragePort: StoragePort = {
  async readObjectBytes(key) {
    const bucket = bucketName();
    if (!bucket) {
      throw new Error("storage not configured");
    }
    try {
      const response = await s3Client().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (!response.Body) {
        return null;
      }
      return new Uint8Array(await response.Body.transformToByteArray());
    } catch (error) {
      const name = (error as { name?: string }).name;
      if (name === "NoSuchKey" || name === "NotFound") {
        return null;
      }
      throw error;
    }
  },
  async copyObject(sourceKey, destinationKey, contentType) {
    const bucket = bucketName();
    if (!bucket) {
      throw new Error("storage not configured");
    }
    await s3Client().send(
      new CopyObjectCommand({
        Bucket: bucket,
        Key: destinationKey,
        CopySource: `/${bucket}/${sourceKey}`,
        ContentType: contentType,
      }),
    );
  },
  async deleteObject(key) {
    const bucket = bucketName();
    if (!bucket) {
      throw new Error("storage not configured");
    }
    await s3Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  },
};
