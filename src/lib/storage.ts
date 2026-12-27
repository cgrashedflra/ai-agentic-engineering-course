import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { imageExtensionForContentType, type ImageContentType } from "./links-shared";

export type StoragePort = {
  readObjectBytes: (key: string) => Promise<Uint8Array | null>;
  copyObject: (sourceKey: string, destinationKey: string, contentType: string) => Promise<void>;
  deleteObject: (key: string) => Promise<void>;
};

function bucketName(): string | null {
  return process.env.R2_BUCKET_NAME?.trim() || null;
}

export function isStorageConfigured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      bucketName(),
  );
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
  const bucket = bucketName();
  if (!bucket) {
    throw new Error("storage not configured");
  }
  const extension = imageExtensionForContentType(input.contentType) ?? "png";
  const stagingKey = `staging/${input.userId}/${randomUUID()}.${extension}`;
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
    expiresAt: new Date(Date.now() + 300_000),
  };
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
