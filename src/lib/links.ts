import sharp from "sharp";
import { prisma } from "./prisma";
import {
  IMAGE_MAX_BYTES,
  IMAGE_MAX_PIXELS,
  TITLE_MAX_LENGTH,
  contentTypeForImageExtension,
  defaultWebTitle,
  deriveFinalImageKey,
  deriveImageTitle,
  normalizeWebUrl,
  parseStagingKey,
  sanitizeImageFileName,
  sniffImageType,
} from "./links-shared";
import { buildPublicUrl, createPublicToken } from "./public-token";
import { r2StoragePort, type StoragePort } from "./storage";
import {
  confirmImageLinkSchema,
  createWebLinkSchema,
  fieldErrorsFromZod,
  linkCursorSchema,
  type FieldErrors,
} from "./validation";

export type LinkListItem = {
  id: string;
  title: string;
  targetKind: "LIVE_PAGE" | "IMAGE";
  targetLabel: string;
  createdAt: string;
};

export type CreateLinkResult =
  | { kind: "created"; linkId: string; publicUrl: string }
  | { kind: "alreadyCreated"; linkId: string }
  | { kind: "error"; fieldErrors: FieldErrors; formError?: string };

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

async function findByClientRequestId(ownerId: string, clientRequestId: string) {
  return prisma.shareLink.findFirst({
    where: { ownerId, clientRequestId },
    select: { id: true },
  });
}

export async function createWebLinkForUser(
  userId: string,
  input: unknown,
): Promise<CreateLinkResult> {
  const parsed = createWebLinkSchema.safeParse(input);
  if (!parsed.success) {
    return { kind: "error", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }
  const normalizedUrl = normalizeWebUrl(parsed.data.targetUrl);
  if (!normalizedUrl) {
    return {
      kind: "error",
      fieldErrors: { targetUrl: "Enter a valid web address." },
    };
  }
  const typedTitle = parsed.data.title?.trim() ?? "";
  const title = (typedTitle || defaultWebTitle(normalizedUrl)).slice(0, TITLE_MAX_LENGTH);

  const existing = await findByClientRequestId(userId, parsed.data.clientRequestId);
  if (existing) {
    return { kind: "alreadyCreated", linkId: existing.id };
  }

  const { token, tokenHash } = createPublicToken();
  try {
    const row = await prisma.shareLink.create({
      data: {
        ownerId: userId,
        clientRequestId: parsed.data.clientRequestId,
        tokenHash,
        title,
        targetKind: "LIVE_PAGE",
        targetUrl: normalizedUrl,
      },
      select: { id: true },
    });
    return {
      kind: "created",
      linkId: row.id,
      publicUrl: buildPublicUrl(token, process.env.BETTER_AUTH_URL),
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await findByClientRequestId(userId, parsed.data.clientRequestId);
      if (raced) {
        return { kind: "alreadyCreated", linkId: raced.id };
      }
    }
    throw error;
  }
}

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ createdAt: createdAt.toISOString(), id }), "utf8").toString(
    "base64url",
  );
}

function decodeCursor(cursor: string | undefined): { createdAt: Date; id: string } | null {
  if (!cursor) {
    return null;
  }
  try {
    const json = Buffer.from(cursor, "base64url").toString("utf8");
    const parsed = linkCursorSchema.safeParse(JSON.parse(json) as unknown);
    if (!parsed.success) {
      return null;
    }
    const createdAt = new Date(parsed.data.createdAt);
    if (Number.isNaN(createdAt.getTime())) {
      return null;
    }
    return { createdAt, id: parsed.data.id };
  } catch {
    return null;
  }
}

export async function listLinksForUser(
  userId: string,
  cursor?: string,
): Promise<{ items: LinkListItem[]; nextCursor?: string }> {
  const decoded = decodeCursor(cursor);
  const rows = await prisma.shareLink.findMany({
    where: {
      ownerId: userId,
      ...(decoded
        ? {
            OR: [
              { createdAt: { lt: decoded.createdAt } },
              { createdAt: decoded.createdAt, id: { lt: decoded.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 101,
    select: {
      id: true,
      title: true,
      targetKind: true,
      targetUrl: true,
      imageFileName: true,
      createdAt: true,
    },
  });

  const page = rows.slice(0, 100);
  const items: LinkListItem[] = page.map((row) => ({
    id: row.id,
    title: row.title?.trim() ? row.title : (row.targetUrl ?? row.imageFileName ?? "Untitled link"),
    targetKind: row.targetKind,
    targetLabel:
      row.targetKind === "LIVE_PAGE" ? (row.targetUrl ?? "") : (row.imageFileName ?? "Image"),
    createdAt: row.createdAt.toISOString(),
  }));

  const last = page[page.length - 1];
  const nextCursor = rows.length > 100 && last ? encodeCursor(last.createdAt, last.id) : undefined;
  return nextCursor ? { items, nextCursor } : { items };
}

export async function confirmImageLinkForUser(
  userId: string,
  input: unknown,
  storage: StoragePort = r2StoragePort,
): Promise<CreateLinkResult> {
  const parsed = confirmImageLinkSchema.safeParse(input);
  if (!parsed.success) {
    return { kind: "error", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }
  const { stagingKey, clientRequestId } = parsed.data;
  const parsedKey = parseStagingKey(stagingKey);
  if (!parsedKey || parsedKey.ownerId !== userId) {
    return {
      kind: "error",
      fieldErrors: {},
      formError: "That upload does not belong to you. Start the upload again.",
    };
  }

  const existing = await findByClientRequestId(userId, clientRequestId);
  if (existing) {
    return { kind: "alreadyCreated", linkId: existing.id };
  }

  let bytes: Uint8Array | null;
  try {
    bytes = await storage.readObjectBytes(stagingKey);
  } catch {
    return {
      kind: "error",
      fieldErrors: {},
      formError: "We could not read that upload. Pick the file again and retry.",
    };
  }
  if (!bytes || bytes.byteLength === 0) {
    return {
      kind: "error",
      fieldErrors: {},
      formError: "We could not find that upload. Pick the file again and retry.",
    };
  }
  if (bytes.byteLength > IMAGE_MAX_BYTES) {
    return {
      kind: "error",
      fieldErrors: {},
      formError: "That image is too large. Choose a file up to 10 MB.",
    };
  }

  const sniffed = sniffImageType(bytes);
  if (!sniffed || sniffed.extension !== parsedKey.extension) {
    return {
      kind: "error",
      fieldErrors: {},
      formError: "That file is not a PNG, JPEG, or WebP image. Pick a different file.",
    };
  }

  let width: number;
  let height: number;
  try {
    const metadata = await sharp(Buffer.from(bytes), {
      failOn: "error",
      limitInputPixels: IMAGE_MAX_PIXELS,
    }).metadata();
    if (!metadata.width || !metadata.height) {
      throw new Error("missing dimensions");
    }
    width = metadata.width;
    height = metadata.height;
    const formatExtension = metadata.format === "jpeg" ? "jpg" : (metadata.format ?? "");
    if (formatExtension !== sniffed.extension) {
      throw new Error("format mismatch");
    }
  } catch {
    return {
      kind: "error",
      fieldErrors: {},
      formError: "We could not read that image. Pick a different file and retry.",
    };
  }
  if (width * height > IMAGE_MAX_PIXELS) {
    return {
      kind: "error",
      fieldErrors: {},
      formError: "That image has too many pixels. Choose a smaller image.",
    };
  }

  const finalKey = deriveFinalImageKey(stagingKey);
  const contentType = contentTypeForImageExtension(parsedKey.extension) ?? sniffed.contentType;
  if (!finalKey) {
    return {
      kind: "error",
      fieldErrors: {},
      formError: "That upload looks wrong. Start the upload again.",
    };
  }

  try {
    await storage.copyObject(stagingKey, finalKey, contentType);
  } catch {
    return {
      kind: "error",
      fieldErrors: {},
      formError: "We could not save that image. Pick the file again and retry.",
    };
  }

  const fileName = sanitizeImageFileName(parsed.data.fileName ?? "", parsedKey.extension);
  const typedTitle = parsed.data.title?.trim() ?? "";
  const title = (typedTitle || deriveImageTitle(fileName)).slice(0, TITLE_MAX_LENGTH);
  const { token, tokenHash } = createPublicToken();

  let row: { id: string };
  try {
    row = await prisma.shareLink.create({
      data: {
        ownerId: userId,
        clientRequestId,
        tokenHash,
        title,
        targetKind: "IMAGE",
        imageStorageKey: finalKey,
        imageFileName: fileName,
        imageContentType: contentType,
        imageSizeBytes: bytes.byteLength,
        imageWidth: width,
        imageHeight: height,
      },
      select: { id: true },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await findByClientRequestId(userId, clientRequestId);
      if (raced) {
        return { kind: "alreadyCreated", linkId: raced.id };
      }
    }
    return {
      kind: "error",
      fieldErrors: {},
      formError: "We could not save that image link. Retry to finish.",
    };
  }

  try {
    await storage.deleteObject(stagingKey);
  } catch {
    // A failed staged deletion leaves only an orphan staging object. The link itself is saved.
  }

  return {
    kind: "created",
    linkId: row.id,
    publicUrl: buildPublicUrl(token, process.env.BETTER_AUTH_URL),
  };
}
