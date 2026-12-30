import sharp from "sharp";
import { prisma } from "./prisma";
import {
  IMAGE_MAX_BYTES,
  IMAGE_MAX_PIXELS,
  contentTypeForImageExtension,
  deriveFinalImageKey,
  normalizeWebUrl,
  parseStagingKey,
  sanitizeImageFileName,
  sniffImageType,
} from "./projects-shared";
import {
  framingReasonSentence,
  runFramingCheck,
  type FramingCheckOutcome,
  type FramingReasonCode,
} from "./framing-check";
import {
  buildPublicUrl,
  createPublicToken,
  decryptPublicToken,
  encryptPublicToken,
  hashPublicToken,
  publicLinkOrigin,
  publicTokenEncryptionSecret,
} from "./public-token";
import type { ShareLinkResult } from "./preview-shared";
import { activeStoragePort, type StoragePort } from "./storage";
import {
  fieldErrorsFromZod,
  projectCursorSchema,
  publishImageProjectSchema,
  publishLiveProjectSchema,
  saveImageDraftSchema,
  saveLiveDraftSchema,
  type FieldErrors,
} from "./validation";

export type ProjectListItem = {
  id: string;
  title: string;
  status: "DRAFT" | "PUBLISHED";
  surface: "LIVE" | "IMAGE";
  targetLabel: string;
  createdAt: string;
};

export type ProjectResult =
  | { kind: "published"; projectId: string; publicUrl: string }
  | { kind: "alreadyPublished"; projectId: string }
  | { kind: "draftSaved"; projectId: string }
  | {
      kind: "checkFailed";
      projectId?: string;
      reasonCode: FramingReasonCode;
      reasonSentence: string;
      targetUrl: string;
      title: string;
    }
  | { kind: "error"; fieldErrors: FieldErrors; formError?: string };

export type DraftProjectData = {
  id: string;
  title: string;
  description?: string;
  targetUrl?: string;
  framingAllowed?: boolean | null;
  framingReason?: FramingReasonCode | null;
  reasonSentence?: string;
  image?: {
    storageKey: string;
    fileName: string;
    contentType: string;
    sizeBytes: number;
    width: number;
    height: number;
  };
};

export type FramingChecker = (targetUrl: string) => Promise<FramingCheckOutcome>;

export const defaultFramingChecker: FramingChecker = (targetUrl) =>
  runFramingCheck(targetUrl, {
    appOrigin: publicLinkOrigin(process.env.BETTER_AUTH_URL),
  });

const projectRowSelect = {
  id: true,
  status: true,
  clientRequestId: true,
  title: true,
  description: true,
  targetUrl: true,
  imageStorageKey: true,
  imageFileName: true,
  imageContentType: true,
  imageSizeBytes: true,
  imageWidth: true,
  imageHeight: true,
  framingAllowed: true,
  framingCheckedAt: true,
  framingReason: true,
} as const;

type ProjectRow = {
  id: string;
  status: "DRAFT" | "PUBLISHED";
  clientRequestId: string | null;
  title: string;
  description: string | null;
  targetUrl: string | null;
  imageStorageKey: string | null;
  imageFileName: string | null;
  imageContentType: string | null;
  imageSizeBytes: number | null;
  imageWidth: number | null;
  imageHeight: number | null;
  framingAllowed: boolean | null;
  framingCheckedAt: Date | null;
  framingReason: FramingReasonCode | null;
};

const clearImageFields = {
  imageStorageKey: null,
  imageFileName: null,
  imageContentType: null,
  imageSizeBytes: null,
  imageWidth: null,
  imageHeight: null,
} as const;

const clearFramingFields = {
  framingAllowed: null,
  framingCheckedAt: null,
  framingReason: null,
} as const;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

function reasonOf(outcome: FramingCheckOutcome): FramingReasonCode | null {
  if (outcome.usable) {
    return null;
  }
  return outcome.reasonCode ?? (outcome.arrived ? "FRAMING_REFUSED" : "UNREACHABLE");
}

async function findByClientRequestId(
  ownerId: string,
  clientRequestId: string,
): Promise<ProjectRow | null> {
  return prisma.project.findFirst({
    where: { ownerId, clientRequestId },
    select: projectRowSelect,
  });
}

async function findProjectRowById(ownerId: string, projectId: string): Promise<ProjectRow | null> {
  return prisma.project.findFirst({
    where: { id: projectId, ownerId },
    select: projectRowSelect,
  });
}

function normalizedDescription(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

type TargetLoad =
  | { kind: "none" }
  | { kind: "draft"; row: ProjectRow }
  | { kind: "published"; row: ProjectRow }
  | { kind: "notFound" };

async function loadTarget(
  userId: string,
  input: { projectId?: string; clientRequestId: string },
): Promise<TargetLoad> {
  let row: ProjectRow | null = null;
  if (input.projectId) {
    row = await prisma.project.findFirst({
      where: { id: input.projectId, ownerId: userId },
      select: projectRowSelect,
    });
    if (!row) {
      return { kind: "notFound" };
    }
  } else {
    row = await findByClientRequestId(userId, input.clientRequestId);
    if (!row) {
      return { kind: "none" };
    }
  }
  return row.status === "PUBLISHED" ? { kind: "published", row } : { kind: "draft", row };
}

const draftNotFoundResult: ProjectResult = {
  kind: "error",
  fieldErrors: {},
  formError: "That draft could not be found. Refresh and try again.",
};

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
    const parsed = projectCursorSchema.safeParse(JSON.parse(json) as unknown);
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

export async function listProjectsForUser(
  userId: string,
  cursor?: string,
): Promise<{ items: ProjectListItem[]; nextCursor?: string }> {
  const decoded = decodeCursor(cursor);
  const rows = await prisma.project.findMany({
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
      status: true,
      targetUrl: true,
      imageFileName: true,
      imageStorageKey: true,
      createdAt: true,
    },
  });

  const page = rows.slice(0, 100);
  const items: ProjectListItem[] = page.map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    surface: row.imageStorageKey ? "IMAGE" : "LIVE",
    targetLabel: row.targetUrl ?? row.imageFileName ?? "",
    createdAt: row.createdAt.toISOString(),
  }));

  const last = page[page.length - 1];
  const nextCursor = rows.length > 100 && last ? encodeCursor(last.createdAt, last.id) : undefined;
  return nextCursor ? { items, nextCursor } : { items };
}

export async function loadDraftProjectForUser(
  userId: string,
  projectId: string,
): Promise<DraftProjectData | null> {
  const row = await prisma.project.findFirst({
    where: { id: projectId, ownerId: userId, status: "DRAFT" },
    select: projectRowSelect,
  });
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    title: row.title,
    ...(row.description ? { description: row.description } : {}),
    ...(row.targetUrl ? { targetUrl: row.targetUrl } : {}),
    framingAllowed: row.framingAllowed,
    framingReason: row.framingReason,
    ...(row.framingReason ? { reasonSentence: framingReasonSentence(row.framingReason) } : {}),
    ...(row.imageStorageKey
      ? {
          image: {
            storageKey: row.imageStorageKey,
            fileName: row.imageFileName ?? "",
            contentType: row.imageContentType ?? "",
            sizeBytes: row.imageSizeBytes ?? 0,
            width: row.imageWidth ?? 0,
            height: row.imageHeight ?? 0,
          },
        }
      : {}),
  };
}

// Owner-only retrieval of the public link. The owner id always comes from the session at the
// action layer. The stored ciphertext is decrypted server side and checked against the stored
// hash before the link is built, so the returned URL is the same /r/<token> clients open.
// A published row with no usable ciphertext (published before ciphertext storage, or an
// undecryptable value after a secret change) rotates once: a fresh token, hash, and ciphertext
// replace the old ones, and older copies of its link stop working.
export async function getShareablePublicUrlForOwner(
  userId: string,
  projectId: string,
): Promise<ShareLinkResult> {
  const secret = publicTokenEncryptionSecret();
  if (!secret) {
    return { kind: "notFound" };
  }
  const row = await prisma.project.findFirst({
    where: { id: projectId, ownerId: userId, status: "PUBLISHED" },
    select: { tokenHash: true, tokenCiphertext: true },
  });
  if (!row?.tokenHash) {
    return { kind: "notFound" };
  }
  const token = row.tokenCiphertext ? decryptPublicToken(row.tokenCiphertext, secret) : undefined;
  if (token && hashPublicToken(token) === row.tokenHash) {
    return { kind: "ready", publicUrl: buildPublicUrl(token, process.env.BETTER_AUTH_URL) };
  }
  const fresh = createPublicToken();
  const freshCiphertext = encryptPublicToken(fresh.token, secret) ?? null;
  const updated = await prisma.project.updateMany({
    where: { id: projectId, ownerId: userId, status: "PUBLISHED", tokenHash: row.tokenHash },
    data: { tokenHash: fresh.tokenHash, tokenCiphertext: freshCiphertext },
  });
  if (updated.count === 1) {
    return { kind: "rotated", publicUrl: buildPublicUrl(fresh.token, process.env.BETTER_AUTH_URL) };
  }
  const raced = await prisma.project.findFirst({
    where: { id: projectId, ownerId: userId, status: "PUBLISHED" },
    select: { tokenHash: true, tokenCiphertext: true },
  });
  const racedToken = raced?.tokenCiphertext
    ? decryptPublicToken(raced.tokenCiphertext, secret)
    : undefined;
  if (raced && racedToken && hashPublicToken(racedToken) === raced.tokenHash) {
    return { kind: "ready", publicUrl: buildPublicUrl(racedToken, process.env.BETTER_AUTH_URL) };
  }
  return { kind: "notFound" };
}

export async function deleteDraftProjectForUser(
  userId: string,
  projectId: string,
): Promise<boolean> {
  const result = await prisma.project.deleteMany({
    where: { id: projectId, ownerId: userId, status: "DRAFT" },
  });
  return result.count > 0;
}

type VerifiedStagedImage =
  | {
      kind: "ok";
      bytes: Uint8Array;
      byteLength: number;
      width: number;
      height: number;
      contentType: string;
      extension: string;
      finalKey: string;
    }
  | { kind: "error"; formError: string };

async function verifyStagedImage(
  stagingKey: string,
  userId: string,
  storage: StoragePort,
): Promise<VerifiedStagedImage> {
  const parsedKey = parseStagingKey(stagingKey);
  if (!parsedKey || parsedKey.ownerId !== userId) {
    return {
      kind: "error",
      formError: "That upload does not belong to you. Start the upload again.",
    };
  }
  let bytes: Uint8Array | null;
  try {
    bytes = await storage.readObjectBytes(stagingKey);
  } catch {
    return {
      kind: "error",
      formError: "We could not read that upload. Pick the file again and retry.",
    };
  }
  if (!bytes || bytes.byteLength === 0) {
    return {
      kind: "error",
      formError: "We could not find that upload. Pick the file again and retry.",
    };
  }
  if (bytes.byteLength > IMAGE_MAX_BYTES) {
    return { kind: "error", formError: "That image is too large. Choose a file up to 10 MB." };
  }
  const sniffed = sniffImageType(bytes);
  if (!sniffed || sniffed.extension !== parsedKey.extension) {
    return {
      kind: "error",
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
      formError: "We could not read that image. Pick a different file and retry.",
    };
  }
  if (width * height > IMAGE_MAX_PIXELS) {
    return { kind: "error", formError: "That image has too many pixels. Choose a smaller image." };
  }
  const finalKey = deriveFinalImageKey(stagingKey);
  if (!finalKey) {
    return { kind: "error", formError: "That upload looks wrong. Start the upload again." };
  }
  return {
    kind: "ok",
    bytes,
    byteLength: bytes.byteLength,
    width,
    height,
    contentType: contentTypeForImageExtension(parsedKey.extension) ?? sniffed.contentType,
    extension: parsedKey.extension,
    finalKey,
  };
}

async function deleteQuietly(storage: StoragePort, key: string): Promise<void> {
  try {
    await storage.deleteObject(key);
  } catch {
    // A failed deletion leaves an orphan object. The saved row stays the source of truth.
  }
}

type ImageFields = {
  imageStorageKey: string;
  imageFileName: string;
  imageContentType: string;
  imageSizeBytes: number;
  imageWidth: number;
  imageHeight: number;
};

type ImageResolution =
  | { kind: "ok"; fields: ImageFields; stagingKey?: string }
  | { kind: "error"; result: ProjectResult };

async function resolveImageFields(
  userId: string,
  input: {
    stagingKey?: string;
    expectedImageKey?: string | null;
    fileName?: string;
  },
  target: ProjectRow | null,
  storage: StoragePort,
): Promise<ImageResolution> {
  if (input.stagingKey) {
    const parsedKey = parseStagingKey(input.stagingKey);
    if (!parsedKey || parsedKey.ownerId !== userId) {
      return {
        kind: "error",
        result: {
          kind: "error",
          fieldErrors: {},
          formError: "That upload does not belong to you. Start the upload again.",
        },
      };
    }
    const verified = await verifyStagedImage(input.stagingKey, userId, storage);
    if (verified.kind === "error") {
      return {
        kind: "error",
        result: { kind: "error", fieldErrors: {}, formError: verified.formError },
      };
    }
    try {
      await storage.copyObject(input.stagingKey, verified.finalKey, verified.contentType);
    } catch {
      return {
        kind: "error",
        result: {
          kind: "error",
          fieldErrors: {},
          formError: "We could not save that image. Pick the file again and retry.",
        },
      };
    }
    const fileName = sanitizeImageFileName(
      input.fileName ?? verified.finalKey.split("/").pop() ?? "",
      parsedKey.extension,
    );
    return {
      kind: "ok",
      stagingKey: input.stagingKey,
      fields: {
        imageStorageKey: verified.finalKey,
        imageFileName: fileName,
        imageContentType: verified.contentType,
        imageSizeBytes: verified.byteLength,
        imageWidth: verified.width,
        imageHeight: verified.height,
      },
    };
  }

  if (input.expectedImageKey) {
    if (
      !target?.imageStorageKey ||
      target.imageStorageKey !== input.expectedImageKey ||
      !target.imageFileName ||
      !target.imageContentType ||
      target.imageSizeBytes === null ||
      !target.imageWidth ||
      !target.imageHeight
    ) {
      return {
        kind: "error",
        result: {
          kind: "error",
          fieldErrors: {},
          formError: "This draft changed since you opened it. Refresh and try again.",
        },
      };
    }
    return {
      kind: "ok",
      fields: {
        imageStorageKey: target.imageStorageKey,
        imageFileName: target.imageFileName,
        imageContentType: target.imageContentType,
        imageSizeBytes: target.imageSizeBytes,
        imageWidth: target.imageWidth,
        imageHeight: target.imageHeight,
      },
    };
  }

  return {
    kind: "error",
    result: {
      kind: "error",
      fieldErrors: { stagingKey: "Choose an image file first." },
    },
  };
}

async function discardUnreferencedFinal(
  storage: StoragePort,
  resolution: Extract<ImageResolution, { kind: "ok" }> | null,
  savedImageStorageKey: string | null | undefined,
): Promise<void> {
  if (resolution?.stagingKey && savedImageStorageKey !== resolution.fields.imageStorageKey) {
    await deleteQuietly(storage, resolution.fields.imageStorageKey);
  }
}

function normalizedOptionalUrl(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) {
    return null;
  }
  return normalizeWebUrl(trimmed);
}

export async function publishLiveProjectForUser(
  userId: string,
  input: unknown,
  checkFraming: FramingChecker = defaultFramingChecker,
): Promise<ProjectResult> {
  const parsed = publishLiveProjectSchema.safeParse(input);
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
  const { title, clientRequestId, projectId } = parsed.data;
  const description = normalizedDescription(parsed.data.description);
  const target = await loadTarget(userId, { projectId, clientRequestId });
  if (target.kind === "notFound") {
    return draftNotFoundResult;
  }
  if (target.kind === "published") {
    return { kind: "alreadyPublished", projectId: target.row.id };
  }
  const draftRow = target.kind === "draft" ? target.row : null;

  const outcome = await checkFraming(normalizedUrl);
  const reasonCode = reasonOf(outcome);
  if (!outcome.usable) {
    if (draftRow) {
      await prisma.project.updateMany({
        where: { id: draftRow.id, ownerId: userId, status: "DRAFT" },
        data: {
          title,
          description,
          targetUrl: normalizedUrl,
          framingAllowed: false,
          framingCheckedAt: new Date(),
          framingReason: reasonCode ?? "UNREACHABLE",
        },
      });
    }
    const code = reasonCode ?? "UNREACHABLE";
    return {
      kind: "checkFailed",
      ...(draftRow ? { projectId: draftRow.id } : {}),
      reasonCode: code,
      reasonSentence: framingReasonSentence(code),
      targetUrl: normalizedUrl,
      title,
    };
  }

  const { token, tokenHash } = createPublicToken();
  const tokenCiphertext = encryptPublicToken(token, publicTokenEncryptionSecret()) ?? null;
  const publicUrl = buildPublicUrl(token, process.env.BETTER_AUTH_URL);
  try {
    if (draftRow) {
      const updated = await prisma.project.updateMany({
        where: { id: draftRow.id, ownerId: userId, status: "DRAFT" },
        data: {
          title,
          description,
          targetUrl: normalizedUrl,
          ...clearImageFields,
          framingAllowed: true,
          framingCheckedAt: new Date(),
          framingReason: null,
          status: "PUBLISHED",
          tokenHash,
          tokenCiphertext,
        },
      });
      if (updated.count !== 1) {
        const fresh = await findProjectRowById(userId, draftRow.id);
        if (fresh?.status === "PUBLISHED") {
          return { kind: "alreadyPublished", projectId: fresh.id };
        }
        return {
          kind: "error",
          fieldErrors: {},
          formError: "This draft changed since you opened it. Refresh and try again.",
        };
      }
      if (draftRow.imageStorageKey) {
        try {
          await deleteQuietly(activeStoragePort(), draftRow.imageStorageKey);
        } catch {
          // The cleared row stays the source of truth.
        }
      }
      return { kind: "published", projectId: draftRow.id, publicUrl };
    }

    const row = await prisma.project.create({
      data: {
        ownerId: userId,
        clientRequestId,
        status: "PUBLISHED",
        tokenHash,
        tokenCiphertext,
        title,
        description,
        targetUrl: normalizedUrl,
        framingAllowed: true,
        framingCheckedAt: new Date(),
        framingReason: null,
      },
      select: { id: true },
    });
    return { kind: "published", projectId: row.id, publicUrl };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await findByClientRequestId(userId, clientRequestId);
      if (raced?.status === "PUBLISHED") {
        return { kind: "alreadyPublished", projectId: raced.id };
      }
      if (raced) {
        return publishLiveProjectForUser(userId, input, checkFraming);
      }
    }
    throw error;
  }
}

export async function saveLiveDraftForUser(
  userId: string,
  input: unknown,
  checkFraming: FramingChecker = defaultFramingChecker,
): Promise<ProjectResult> {
  const parsed = saveLiveDraftSchema.safeParse(input);
  if (!parsed.success) {
    return { kind: "error", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }
  const { title, clientRequestId, projectId } = parsed.data;
  const description = normalizedDescription(parsed.data.description);
  const rawUrl = parsed.data.targetUrl?.trim() ?? "";
  const normalizedUrl = rawUrl ? normalizeWebUrl(rawUrl) : null;
  if (rawUrl && !normalizedUrl) {
    return {
      kind: "error",
      fieldErrors: { targetUrl: "Enter a valid web address." },
    };
  }

  const target = await loadTarget(userId, { projectId, clientRequestId });
  if (target.kind === "notFound") {
    return draftNotFoundResult;
  }
  if (target.kind === "published") {
    return { kind: "alreadyPublished", projectId: target.row.id };
  }
  const draftRow = target.kind === "draft" ? target.row : null;

  let framingFields: {
    framingAllowed: boolean | null;
    framingCheckedAt: Date | null;
    framingReason: FramingReasonCode | null;
  } = { framingAllowed: null, framingCheckedAt: null, framingReason: null };
  if (normalizedUrl) {
    const outcome = await checkFraming(normalizedUrl);
    framingFields = {
      framingAllowed: outcome.usable,
      framingCheckedAt: new Date(),
      framingReason: reasonOf(outcome),
    };
  }

  try {
    if (draftRow) {
      const updated = await prisma.project.updateMany({
        where: { id: draftRow.id, ownerId: userId, status: "DRAFT" },
        data: { title, description, targetUrl: normalizedUrl, ...framingFields },
      });
      if (updated.count !== 1) {
        const fresh = await findProjectRowById(userId, draftRow.id);
        if (fresh?.status === "PUBLISHED") {
          return { kind: "alreadyPublished", projectId: fresh.id };
        }
        return {
          kind: "error",
          fieldErrors: {},
          formError: "This draft changed since you opened it. Refresh and try again.",
        };
      }
      return { kind: "draftSaved", projectId: draftRow.id };
    }

    const row = await prisma.project.create({
      data: {
        ownerId: userId,
        clientRequestId,
        status: "DRAFT",
        tokenHash: null,
        title,
        description,
        targetUrl: normalizedUrl,
        ...framingFields,
      },
      select: { id: true },
    });
    return { kind: "draftSaved", projectId: row.id };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await findByClientRequestId(userId, clientRequestId);
      if (raced?.status === "DRAFT") {
        return { kind: "draftSaved", projectId: raced.id };
      }
      if (raced) {
        return { kind: "alreadyPublished", projectId: raced.id };
      }
    }
    throw error;
  }
}

export async function publishImageProjectForUser(
  userId: string,
  input: unknown,
  storage: StoragePort = activeStoragePort(),
): Promise<ProjectResult> {
  const parsed = publishImageProjectSchema.safeParse(input);
  if (!parsed.success) {
    return { kind: "error", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }
  const { title, clientRequestId, projectId } = parsed.data;
  const description = normalizedDescription(parsed.data.description);
  const rawUrl = parsed.data.targetUrl?.trim() ?? "";
  const visitUrl = normalizedOptionalUrl(parsed.data.targetUrl);
  if (rawUrl && !visitUrl) {
    return {
      kind: "error",
      fieldErrors: { targetUrl: "Enter a valid web address." },
    };
  }

  const target = await loadTarget(userId, { projectId, clientRequestId });
  if (target.kind === "notFound") {
    return draftNotFoundResult;
  }
  if (target.kind === "published") {
    return { kind: "alreadyPublished", projectId: target.row.id };
  }
  const draftRow = target.kind === "draft" ? target.row : null;

  const resolution = await resolveImageFields(userId, parsed.data, draftRow, storage);
  if (resolution.kind === "error") {
    return resolution.result;
  }
  const fields = resolution.fields;

  const { token, tokenHash } = createPublicToken();
  const tokenCiphertext = encryptPublicToken(token, publicTokenEncryptionSecret()) ?? null;
  const publicUrl = buildPublicUrl(token, process.env.BETTER_AUTH_URL);
  try {
    if (draftRow) {
      const updated = await prisma.project.updateMany({
        where: {
          id: draftRow.id,
          ownerId: userId,
          status: "DRAFT",
          ...(parsed.data.expectedImageKey
            ? { imageStorageKey: parsed.data.expectedImageKey }
            : {}),
          ...(parsed.data.stagingKey && !parsed.data.expectedImageKey && draftRow.imageStorageKey
            ? { imageStorageKey: draftRow.imageStorageKey }
            : {}),
        },
        data: {
          title,
          description,
          targetUrl: visitUrl,
          ...fields,
          ...clearFramingFields,
          status: "PUBLISHED",
          tokenHash,
          tokenCiphertext,
        },
      });
      if (updated.count !== 1) {
        const fresh = await findProjectRowById(userId, draftRow.id);
        await discardUnreferencedFinal(storage, resolution, fresh?.imageStorageKey);
        if (fresh?.status === "PUBLISHED") {
          return { kind: "alreadyPublished", projectId: fresh.id };
        }
        return {
          kind: "error",
          fieldErrors: {},
          formError: "This draft changed since you opened it. Refresh and try again.",
        };
      }
      if (resolution.stagingKey) {
        await deleteQuietly(storage, resolution.stagingKey);
      }
      if (draftRow.imageStorageKey && draftRow.imageStorageKey !== fields.imageStorageKey) {
        await deleteQuietly(storage, draftRow.imageStorageKey);
      }
      return { kind: "published", projectId: draftRow.id, publicUrl };
    }

    const row = await prisma.project.create({
      data: {
        ownerId: userId,
        clientRequestId,
        status: "PUBLISHED",
        tokenHash,
        tokenCiphertext,
        title,
        description,
        targetUrl: visitUrl,
        ...fields,
      },
      select: { id: true },
    });
    if (resolution.stagingKey) {
      await deleteQuietly(storage, resolution.stagingKey);
    }
    return { kind: "published", projectId: row.id, publicUrl };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await findByClientRequestId(userId, clientRequestId);
      await discardUnreferencedFinal(storage, resolution, raced?.imageStorageKey);
      if (raced?.status === "PUBLISHED") {
        return { kind: "alreadyPublished", projectId: raced.id };
      }
      if (raced) {
        return publishImageProjectForUser(userId, input, storage);
      }
    } else {
      const saved = draftRow
        ? await findProjectRowById(userId, draftRow.id)
        : await findByClientRequestId(userId, clientRequestId);
      await discardUnreferencedFinal(storage, resolution, saved?.imageStorageKey);
    }
    throw error;
  }
}

export async function saveImageDraftForUser(
  userId: string,
  input: unknown,
  storage: StoragePort = activeStoragePort(),
): Promise<ProjectResult> {
  const parsed = saveImageDraftSchema.safeParse(input);
  if (!parsed.success) {
    return { kind: "error", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }
  const { title, clientRequestId, projectId } = parsed.data;
  const description = normalizedDescription(parsed.data.description);
  const rawUrl = parsed.data.targetUrl?.trim() ?? "";
  const visitUrl = normalizedOptionalUrl(parsed.data.targetUrl);
  if (rawUrl && !visitUrl) {
    return {
      kind: "error",
      fieldErrors: { targetUrl: "Enter a valid web address." },
    };
  }

  const target = await loadTarget(userId, { projectId, clientRequestId });
  if (target.kind === "notFound") {
    return draftNotFoundResult;
  }
  if (target.kind === "published") {
    return { kind: "alreadyPublished", projectId: target.row.id };
  }
  const draftRow = target.kind === "draft" ? target.row : null;

  let resolution: Extract<ImageResolution, { kind: "ok" }> | null = null;
  if (parsed.data.stagingKey || parsed.data.expectedImageKey) {
    const resolved = await resolveImageFields(userId, parsed.data, draftRow, storage);
    if (resolved.kind === "error") {
      return resolved.result;
    }
    resolution = resolved;
  }

  const keepFraming = draftRow !== null && (draftRow.targetUrl ?? null) === (visitUrl ?? null);
  const framingData = keepFraming ? {} : { ...clearFramingFields };

  try {
    if (draftRow) {
      const updated = await prisma.project.updateMany({
        where: {
          id: draftRow.id,
          ownerId: userId,
          status: "DRAFT",
          ...(parsed.data.expectedImageKey
            ? { imageStorageKey: parsed.data.expectedImageKey }
            : {}),
          ...(parsed.data.stagingKey && !parsed.data.expectedImageKey && draftRow.imageStorageKey
            ? { imageStorageKey: draftRow.imageStorageKey }
            : {}),
        },
        data: {
          title,
          description,
          targetUrl: visitUrl,
          ...(resolution ? resolution.fields : {}),
          ...framingData,
        },
      });
      if (updated.count !== 1) {
        const fresh = await findProjectRowById(userId, draftRow.id);
        await discardUnreferencedFinal(storage, resolution, fresh?.imageStorageKey);
        if (fresh?.status === "PUBLISHED") {
          return { kind: "alreadyPublished", projectId: fresh.id };
        }
        return {
          kind: "error",
          fieldErrors: {},
          formError: "This draft changed since you opened it. Refresh and try again.",
        };
      }
      if (resolution?.stagingKey) {
        await deleteQuietly(storage, resolution.stagingKey);
      }
      if (
        resolution &&
        draftRow.imageStorageKey &&
        draftRow.imageStorageKey !== resolution.fields.imageStorageKey
      ) {
        await deleteQuietly(storage, draftRow.imageStorageKey);
      }
      return { kind: "draftSaved", projectId: draftRow.id };
    }

    const row = await prisma.project.create({
      data: {
        ownerId: userId,
        clientRequestId,
        status: "DRAFT",
        tokenHash: null,
        title,
        description,
        targetUrl: visitUrl,
        ...(resolution ? resolution.fields : {}),
      },
      select: { id: true },
    });
    if (resolution?.stagingKey) {
      await deleteQuietly(storage, resolution.stagingKey);
    }
    return { kind: "draftSaved", projectId: row.id };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await findByClientRequestId(userId, clientRequestId);
      await discardUnreferencedFinal(storage, resolution, raced?.imageStorageKey);
      if (raced?.status === "DRAFT") {
        return { kind: "draftSaved", projectId: raced.id };
      }
      if (raced) {
        return { kind: "alreadyPublished", projectId: raced.id };
      }
    } else {
      const saved = draftRow
        ? await findProjectRowById(userId, draftRow.id)
        : await findByClientRequestId(userId, clientRequestId);
      await discardUnreferencedFinal(storage, resolution, saved?.imageStorageKey);
    }
    throw error;
  }
}
