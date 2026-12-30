import type { FramingReasonCode } from "./framing-check";
import { prisma } from "./prisma";
import {
  buildThreads,
  derivePeople,
  derivePreviewMode,
  type PersonRow,
  type PreviewCommentInput,
  type PreviewMode,
  type PreviewThread,
} from "./preview-shared";
import { hashPublicToken } from "./public-token";

export type PreviewProjectData = {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  targetUrl?: string;
  imageFileName?: string;
  mode: PreviewMode;
  imageStorageKey?: string;
  imageWidth?: number;
  imageHeight?: number;
  framingReason?: FramingReasonCode;
  owner: { name: string; imageSrc?: string };
  threads: PreviewThread[];
  people: PersonRow[];
};

function safeImageSrc(value: string | null | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  if (value.startsWith("/") || value.startsWith("https://") || value.startsWith("data:image/")) {
    return value;
  }
  return undefined;
}

const previewSelect = {
  id: true,
  title: true,
  description: true,
  targetUrl: true,
  imageFileName: true,
  imageStorageKey: true,
  imageWidth: true,
  imageHeight: true,
  framingAllowed: true,
  framingReason: true,
  owner: { select: { id: true, name: true, image: true } },
} as const;

type PreviewRow = {
  id: string;
  title: string;
  description: string | null;
  targetUrl: string | null;
  imageFileName: string | null;
  imageStorageKey: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  framingAllowed: boolean | null;
  framingReason: FramingReasonCode | null;
  owner: { id: string; name: string; image: string | null };
};

async function assemblePreview(row: PreviewRow): Promise<PreviewProjectData> {
  const commentRows = await prisma.comment.findMany({
    where: { projectId: row.id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      parentId: true,
      authorKind: true,
      authorUserId: true,
      authorName: true,
      body: true,
      pinX: true,
      pinY: true,
      status: true,
      createdAt: true,
      author: { select: { image: true } },
    },
  });

  const comments: PreviewCommentInput[] = commentRows.map((comment) => ({
    id: comment.id,
    parentId: comment.parentId,
    authorKind: comment.authorKind,
    authorName: comment.authorName,
    body: comment.body,
    pinX: comment.pinX,
    pinY: comment.pinY,
    status: comment.status,
    createdAt: comment.createdAt.toISOString(),
    imageSrc: safeImageSrc(comment.author?.image),
  }));

  const ownerName = row.owner.name;
  const people = derivePeople(
    { userId: row.owner.id, name: ownerName, imageSrc: safeImageSrc(row.owner.image) },
    commentRows.map((comment) => ({
      authorKind: comment.authorKind,
      authorUserId: comment.authorUserId,
      authorName: comment.authorName,
      imageSrc: safeImageSrc(comment.author?.image),
      createdAt: comment.createdAt.toISOString(),
    })),
  );

  return {
    id: row.id,
    ownerId: row.owner.id,
    title: row.title,
    ...(row.description ? { description: row.description } : {}),
    ...(row.targetUrl ? { targetUrl: row.targetUrl } : {}),
    ...(row.imageFileName ? { imageFileName: row.imageFileName } : {}),
    mode: derivePreviewMode({
      hasImage: Boolean(row.imageStorageKey),
      framingAllowed: row.framingAllowed,
    }),
    ...(row.imageStorageKey ? { imageStorageKey: row.imageStorageKey } : {}),
    ...(row.imageWidth ? { imageWidth: row.imageWidth } : {}),
    ...(row.imageHeight ? { imageHeight: row.imageHeight } : {}),
    ...(row.framingReason ? { framingReason: row.framingReason } : {}),
    owner: {
      name: ownerName,
      ...(safeImageSrc(row.owner.image) ? { imageSrc: safeImageSrc(row.owner.image) } : {}),
    },
    threads: buildThreads(comments),
    people,
  };
}

export async function readPreviewByToken(token: string): Promise<PreviewProjectData | null> {
  const row = await prisma.project.findFirst({
    where: { tokenHash: hashPublicToken(token), status: "PUBLISHED" },
    select: previewSelect,
  });
  if (!row) {
    return null;
  }
  return assemblePreview(row);
}

export type OwnerPreviewResolution =
  { kind: "notFound" } | { kind: "draft" } | { kind: "published"; data: PreviewProjectData };

export async function resolveOwnerPreview(
  userId: string,
  projectId: string,
): Promise<OwnerPreviewResolution> {
  const row = await prisma.project.findFirst({
    where: { id: projectId, ownerId: userId },
    select: { ...previewSelect, status: true },
  });
  if (!row) {
    return { kind: "notFound" };
  }
  if (row.status === "DRAFT") {
    return { kind: "draft" };
  }
  return { kind: "published", data: await assemblePreview(row) };
}
