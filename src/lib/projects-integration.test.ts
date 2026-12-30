import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IMAGE_MAX_BYTES } from "./projects-shared";
import type { FramingCheckOutcome } from "./framing-check";
import { decryptPublicToken, publicTokenEncryptionSecret } from "./public-token";
import type { StoragePort } from "./storage";

function loadDotEnvDatabaseUrl(): string | undefined {
  try {
    const text = readFileSync(new URL("../../.env", import.meta.url), "utf8");
    for (const line of text.split("\n")) {
      const match = line.match(/^\s*DATABASE_URL\s*=\s*"?([^"\n]+)"?\s*$/);
      if (match?.[1]) {
        return match[1].trim();
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

process.env.DATABASE_URL ??= loadDotEnvDatabaseUrl();
process.env.BETTER_AUTH_SECRET ??= "test-secret-with-at-least-32-characters!!";
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";

const { prisma } = await import("./prisma");
const {
  getShareablePublicUrlForOwner,
  listProjectsForUser,
  publishImageProjectForUser,
  publishLiveProjectForUser,
  saveImageDraftForUser,
  saveLiveDraftForUser,
} = await import("./projects");

const usableFraming = async (): Promise<FramingCheckOutcome> => ({
  usable: true,
  arrived: true,
  reasonCode: null,
});

const refusedFraming = async (): Promise<FramingCheckOutcome> => ({
  usable: false,
  arrived: true,
  reasonCode: "FRAMING_REFUSED",
});

let dbReady = false;
const createdUserIds: string[] = [];

beforeAll(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbReady = true;
  } catch {
    dbReady = false;
  }
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await prisma.$disconnect();
});

async function makeUser(): Promise<string> {
  const id = randomUUID();
  createdUserIds.push(id);
  await prisma.user.create({
    data: {
      id,
      name: "Test Sharer",
      email: `test-${id}@example.com`,
    },
  });
  return id;
}

function fakeStorage(
  initial: Record<string, Uint8Array>,
  options: {
    failRead?: boolean;
    failCopy?: boolean;
    failDelete?: boolean;
    onCopy?: (source: string, destination: string) => Promise<void> | void;
  } = {},
) {
  const objects = new Map(Object.entries(initial));
  const copies: Array<{ source: string; destination: string }> = [];
  const port: StoragePort = {
    async readObjectBytes(key) {
      if (options.failRead) {
        throw new Error("read failed");
      }
      return objects.get(key) ?? null;
    },
    async copyObject(source, destination) {
      copies.push({ source, destination });
      if (options.failCopy) {
        throw new Error("copy failed");
      }
      const bytes = objects.get(source);
      if (!bytes) {
        throw new Error("missing source");
      }
      objects.set(destination, bytes);
      await options.onCopy?.(source, destination);
    },
    async deleteObject(key) {
      if (options.failDelete) {
        throw new Error("delete failed");
      }
      objects.delete(key);
    },
  };
  return { objects, copies, port };
}

async function sampleBytes(format: "png" | "jpeg"): Promise<Uint8Array> {
  const created = sharp({
    create: { width: 12, height: 8, channels: 3, background: { r: 255, g: 106, b: 31 } },
  });
  const buffer =
    format === "png" ? await created.png().toBuffer() : await created.jpeg().toBuffer();
  return new Uint8Array(buffer);
}

function tokenHashFor(label: string): string {
  return createHash("sha256").update(label, "utf8").digest("hex");
}

describe("project creation against the real database with stubbed storage", () => {
  it("publishes a live project once and treats a retry as already published", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const clientRequestId = randomUUID();
    const first = await publishLiveProjectForUser(
      userId,
      {
        title: "Pricing page",
        targetUrl: "example.com/pricing",
        clientRequestId,
      },
      usableFraming,
    );
    expect(first.kind).toBe("published");
    if (first.kind === "published") {
      expect(first.publicUrl).toMatch(/\/r\/[A-Za-z0-9_-]{43}$/);
    }
    const second = await publishLiveProjectForUser(
      userId,
      {
        title: "Pricing page",
        targetUrl: "example.com/pricing",
        clientRequestId,
      },
      usableFraming,
    );
    expect(second.kind).toBe("alreadyPublished");
    const rows = await prisma.project.findMany({ where: { ownerId: userId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("PUBLISHED");
    expect(rows[0]?.targetUrl).toBe("https://example.com/pricing");
    expect(rows[0]?.title).toBe("Pricing page");
    expect(rows[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]?.framingAllowed).toBe(true);
    expect(rows[0]?.framingCheckedAt).toBeInstanceOf(Date);
    expect(rows[0]?.framingReason).toBeNull();
    expect(rows[0]?.imageStorageKey).toBeNull();
  });

  // covers: AC-10, AC-13
  it("stores token ciphertext at publish and returns the identical public URL to the owner", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const published = await publishLiveProjectForUser(
      userId,
      {
        title: "Shareable page",
        targetUrl: "example.com/shareable",
        clientRequestId: randomUUID(),
      },
      usableFraming,
    );
    expect(published.kind).toBe("published");
    if (published.kind !== "published") {
      return;
    }
    const token = published.publicUrl.split("/r/").pop() ?? "";
    const row = await prisma.project.findUnique({
      where: { id: published.projectId },
      select: { tokenHash: true, tokenCiphertext: true },
    });
    expect(row?.tokenCiphertext).toBeTruthy();
    expect(row?.tokenCiphertext).not.toContain(token);
    expect(decryptPublicToken(row!.tokenCiphertext!, publicTokenEncryptionSecret())).toBe(token);

    const ownerResult = await getShareablePublicUrlForOwner(userId, published.projectId);
    expect(ownerResult).toEqual({ kind: "ready", publicUrl: published.publicUrl });

    const otherUserId = await makeUser();
    expect(await getShareablePublicUrlForOwner(otherUserId, published.projectId)).toEqual({
      kind: "notFound",
    });
    expect(await getShareablePublicUrlForOwner(userId, "no-such-project")).toEqual({
      kind: "notFound",
    });
  });

  // covers: AC-10
  it("rotates a legacy published row with no ciphertext once, then serves the same link", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const published = await publishLiveProjectForUser(
      userId,
      {
        title: "Legacy page",
        targetUrl: "example.com/legacy",
        clientRequestId: randomUUID(),
      },
      usableFraming,
    );
    expect(published.kind).toBe("published");
    if (published.kind !== "published") {
      return;
    }
    await prisma.project.update({
      where: { id: published.projectId },
      data: { tokenCiphertext: null },
    });

    const rotated = await getShareablePublicUrlForOwner(userId, published.projectId);
    expect(rotated.kind).toBe("rotated");
    if (rotated.kind !== "rotated") {
      return;
    }
    expect(rotated.publicUrl).not.toBe(published.publicUrl);
    expect(rotated.publicUrl).toMatch(/\/r\/[A-Za-z0-9_-]{43}$/);
    const row = await prisma.project.findUnique({
      where: { id: published.projectId },
      select: { tokenCiphertext: true },
    });
    const rotatedToken = rotated.publicUrl.split("/r/").pop() ?? "";
    expect(decryptPublicToken(row!.tokenCiphertext!, publicTokenEncryptionSecret())).toBe(
      rotatedToken,
    );

    const again = await getShareablePublicUrlForOwner(userId, published.projectId);
    expect(again).toEqual({ kind: "ready", publicUrl: rotated.publicUrl });
  });

  it("returns checkFailed with the reason and saves nothing for a fresh blocked live publish", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const result = await publishLiveProjectForUser(
      userId,
      {
        title: "Framed page",
        targetUrl: "https://framed.example/page",
        clientRequestId: randomUUID(),
      },
      refusedFraming,
    );
    expect(result.kind).toBe("checkFailed");
    if (result.kind === "checkFailed") {
      expect(result.reasonCode).toBe("FRAMING_REFUSED");
      expect(result.reasonSentence).toMatch(/refuses to be shown in a frame/);
      expect(result.targetUrl).toBe("https://framed.example/page");
      expect(result.title).toBe("Framed page");
      expect(result.projectId).toBeUndefined();
    }
    expect(await prisma.project.count({ where: { ownerId: userId } })).toBe(0);
  });

  it("publishes an image project with a visit link, then treats a retry as already published", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const objectId = randomUUID();
    const stagingKey = `staging/${userId}/${objectId}.png`;
    const png = await sampleBytes("png");
    const fake = fakeStorage({ [stagingKey]: png });
    const clientRequestId = randomUUID();

    const first = await publishImageProjectForUser(
      userId,
      {
        stagingKey,
        clientRequestId,
        title: "Front photo",
        targetUrl: "example.com/visit",
        fileName: "Sample Photo.PNG",
      },
      fake.port,
    );
    expect(first.kind).toBe("published");

    const row = await prisma.project.findFirst({ where: { ownerId: userId } });
    expect(row?.status).toBe("PUBLISHED");
    expect(row?.targetUrl).toBe("https://example.com/visit");
    expect(row?.imageStorageKey).toBe(`images/${userId}/${objectId}.png`);
    expect(row?.imageWidth).toBe(12);
    expect(row?.imageHeight).toBe(8);
    expect(row?.imageSizeBytes).toBe(png.length);
    expect(row?.imageContentType).toBe("image/png");
    expect(row?.framingAllowed).toBeNull();
    expect(row?.framingReason).toBeNull();
    expect(row?.title).toBe("Front photo");
    expect(fake.objects.has(stagingKey)).toBe(false);
    expect(fake.objects.has(`images/${userId}/${objectId}.png`)).toBe(true);

    const second = await publishImageProjectForUser(
      userId,
      {
        stagingKey,
        clientRequestId,
        title: "Front photo",
        targetUrl: "example.com/visit",
        fileName: "Sample Photo.PNG",
      },
      fake.port,
    );
    expect(second.kind).toBe("alreadyPublished");
    expect(fake.copies).toHaveLength(1);
    expect(await prisma.project.count({ where: { ownerId: userId } })).toBe(1);
  });

  it("returns already published and cleans the copied final when an image publish loses a race", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const draft = await prisma.project.create({
      data: {
        ownerId: userId,
        status: "DRAFT",
        tokenHash: null,
        clientRequestId: randomUUID(),
        title: "Raced draft",
      },
    });
    const objectId = randomUUID();
    const stagingKey = `staging/${userId}/${objectId}.png`;
    const finalKey = `images/${userId}/${objectId}.png`;
    const fake = fakeStorage(
      { [stagingKey]: await sampleBytes("png") },
      {
        async onCopy() {
          await prisma.project.update({
            where: { id: draft.id },
            data: {
              status: "PUBLISHED",
              tokenHash: tokenHashFor(`winner-${draft.id}`),
              targetUrl: "https://example.com/winner",
              framingAllowed: true,
              framingCheckedAt: new Date("2026-12-30T00:00:00.000Z"),
            },
          });
        },
      },
    );

    const result = await publishImageProjectForUser(
      userId,
      {
        stagingKey,
        projectId: draft.id,
        clientRequestId: randomUUID(),
        title: "Raced draft",
        fileName: "race.png",
      },
      fake.port,
    );
    expect(result).toEqual({ kind: "alreadyPublished", projectId: draft.id });
    expect(fake.copies).toHaveLength(1);
    expect(fake.objects.has(stagingKey)).toBe(true);
    expect(fake.objects.has(finalKey)).toBe(false);
    const row = await prisma.project.findUnique({ where: { id: draft.id } });
    expect(row?.status).toBe("PUBLISHED");
    expect(row?.imageStorageKey).toBeNull();
    expect(row?.targetUrl).toBe("https://example.com/winner");
  });

  it("returns already published and cleans the copied final when an image draft save loses a race", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const draft = await prisma.project.create({
      data: {
        ownerId: userId,
        status: "DRAFT",
        tokenHash: null,
        clientRequestId: randomUUID(),
        title: "Raced image draft",
      },
    });
    const objectId = randomUUID();
    const stagingKey = `staging/${userId}/${objectId}.png`;
    const finalKey = `images/${userId}/${objectId}.png`;
    const fake = fakeStorage(
      { [stagingKey]: await sampleBytes("png") },
      {
        async onCopy() {
          await prisma.project.update({
            where: { id: draft.id },
            data: {
              status: "PUBLISHED",
              tokenHash: tokenHashFor(`winner-draft-${draft.id}`),
              targetUrl: "https://example.com/winner-draft",
              framingAllowed: true,
              framingCheckedAt: new Date("2026-12-30T00:00:00.000Z"),
            },
          });
        },
      },
    );

    const result = await saveImageDraftForUser(
      userId,
      {
        stagingKey,
        projectId: draft.id,
        clientRequestId: randomUUID(),
        title: "Raced image draft",
        fileName: "race.png",
      },
      fake.port,
    );
    expect(result).toEqual({ kind: "alreadyPublished", projectId: draft.id });
    expect(fake.copies).toHaveLength(1);
    expect(fake.objects.has(stagingKey)).toBe(true);
    expect(fake.objects.has(finalKey)).toBe(false);
  });

  it("saves no row when the staged bytes are not an image", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const stagingKey = `staging/${userId}/${randomUUID()}.png`;
    const fake = fakeStorage({
      [stagingKey]: new TextEncoder().encode("this is not a png at all"),
    });
    const result = await publishImageProjectForUser(
      userId,
      { stagingKey, clientRequestId: randomUUID(), title: "Fake", fileName: "fake.png" },
      fake.port,
    );
    expect(result.kind).toBe("error");
    expect(fake.copies).toHaveLength(0);
    expect(await prisma.project.count({ where: { ownerId: userId } })).toBe(0);
  });

  it("refuses another user staging key", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const ownerId = await makeUser();
    const otherId = await makeUser();
    const stagingKey = `staging/${ownerId}/${randomUUID()}.png`;
    const fake = fakeStorage({ [stagingKey]: new Uint8Array([1, 2, 3]) });
    const result = await publishImageProjectForUser(
      otherId,
      { stagingKey, clientRequestId: randomUUID(), title: "Mine", fileName: "x.png" },
      fake.port,
    );
    expect(result.kind).toBe("error");
    expect(await prisma.project.count({ where: { ownerId: otherId } })).toBe(0);
  });

  it("requires a title on publish and on draft paths", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const blankPublish = await publishLiveProjectForUser(
      userId,
      {
        title: "   ",
        targetUrl: "example.com/pricing",
        clientRequestId: randomUUID(),
      },
      usableFraming,
    );
    expect(blankPublish.kind).toBe("error");
    if (blankPublish.kind === "error") {
      expect(blankPublish.fieldErrors.title).toBeTruthy();
    }

    const blankDraft = await saveLiveDraftForUser(userId, {
      title: "",
      clientRequestId: randomUUID(),
    });
    expect(blankDraft.kind).toBe("error");
    expect(await prisma.project.count({ where: { ownerId: userId } })).toBe(0);
  });

  it("returns already published when a live publish or live draft save loses a race", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const publishDraft = await prisma.project.create({
      data: {
        ownerId: userId,
        status: "DRAFT",
        tokenHash: null,
        clientRequestId: randomUUID(),
        title: "Raced live publish",
      },
    });
    const publishResult = await publishLiveProjectForUser(
      userId,
      {
        title: "Raced live publish",
        targetUrl: "https://example.com/loser",
        clientRequestId: randomUUID(),
        projectId: publishDraft.id,
      },
      async () => {
        await prisma.project.update({
          where: { id: publishDraft.id },
          data: {
            status: "PUBLISHED",
            tokenHash: tokenHashFor(`winner-live-publish-${publishDraft.id}`),
            targetUrl: "https://example.com/winner",
            framingAllowed: true,
            framingCheckedAt: new Date("2026-12-30T00:00:00.000Z"),
          },
        });
        return usableFraming();
      },
    );
    expect(publishResult).toEqual({ kind: "alreadyPublished", projectId: publishDraft.id });
    const publishedRow = await prisma.project.findUnique({ where: { id: publishDraft.id } });
    expect(publishedRow?.targetUrl).toBe("https://example.com/winner");

    const draftSave = await prisma.project.create({
      data: {
        ownerId: userId,
        status: "DRAFT",
        tokenHash: null,
        clientRequestId: randomUUID(),
        title: "Raced live draft",
      },
    });
    const draftResult = await saveLiveDraftForUser(
      userId,
      {
        title: "Raced live draft",
        targetUrl: "https://example.com/loser-draft",
        clientRequestId: randomUUID(),
        projectId: draftSave.id,
      },
      async () => {
        await prisma.project.update({
          where: { id: draftSave.id },
          data: {
            status: "PUBLISHED",
            tokenHash: tokenHashFor(`winner-live-draft-${draftSave.id}`),
            targetUrl: "https://example.com/winner-draft",
            framingAllowed: true,
            framingCheckedAt: new Date("2026-12-30T00:00:00.000Z"),
          },
        });
        return usableFraming();
      },
    );
    expect(draftResult).toEqual({ kind: "alreadyPublished", projectId: draftSave.id });
    const savedRow = await prisma.project.findUnique({ where: { id: draftSave.id } });
    expect(savedRow?.targetUrl).toBe("https://example.com/winner-draft");
  });

  it("saves a title only draft with no token and no framing ruling", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const result = await saveLiveDraftForUser(userId, {
      title: "Later plans",
      clientRequestId: randomUUID(),
    });
    expect(result.kind).toBe("draftSaved");
    const row = await prisma.project.findFirst({ where: { ownerId: userId } });
    expect(row?.status).toBe("DRAFT");
    expect(row?.tokenHash).toBeNull();
    expect(row?.targetUrl).toBeNull();
    expect(row?.imageStorageKey).toBeNull();
    expect(row?.framingAllowed).toBeNull();
    if (result.kind === "draftSaved") {
      expect(result.projectId).toBe(row?.id);
    }
  });

  it("saves a failed live draft with its reason code stored", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const result = await saveLiveDraftForUser(
      userId,
      {
        title: "Blocked draft",
        targetUrl: "https://blocked.example/page",
        clientRequestId: randomUUID(),
      },
      refusedFraming,
    );
    expect(result.kind).toBe("draftSaved");
    const row = await prisma.project.findFirst({ where: { ownerId: userId } });
    expect(row?.status).toBe("DRAFT");
    expect(row?.tokenHash).toBeNull();
    expect(row?.framingAllowed).toBe(false);
    expect(row?.framingReason).toBe("FRAMING_REFUSED");
    expect(row?.framingCheckedAt).toBeInstanceOf(Date);
  });

  it("treats the same attempt id as separate work for two different users", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const firstUser = await makeUser();
    const secondUser = await makeUser();
    const clientRequestId = randomUUID();

    const first = await publishLiveProjectForUser(
      firstUser,
      {
        title: "Shared attempt",
        targetUrl: "example.com/shared-attempt",
        clientRequestId,
      },
      usableFraming,
    );
    const second = await publishLiveProjectForUser(
      secondUser,
      {
        title: "Shared attempt",
        targetUrl: "example.com/shared-attempt",
        clientRequestId,
      },
      usableFraming,
    );

    expect(first.kind).toBe("published");
    expect(second.kind).toBe("published");
    if (first.kind === "published" && second.kind === "published") {
      expect(second.projectId).not.toBe(first.projectId);
      expect(second.publicUrl).not.toBe(first.publicUrl);
    }
    expect(await prisma.project.count({ where: { ownerId: firstUser } })).toBe(1);
    expect(await prisma.project.count({ where: { ownerId: secondUser } })).toBe(1);
  });

  it("rejects bad web and image input on the server before any row work starts", async () => {
    const userId = randomUUID();
    const badScheme = await publishLiveProjectForUser(userId, {
      title: "Bad scheme",
      targetUrl: "ftp://example.com",
      clientRequestId: randomUUID(),
    });
    expect(badScheme.kind).toBe("error");
    if (badScheme.kind === "error") {
      expect(badScheme.fieldErrors.targetUrl).toBeTruthy();
    }

    const longTitle = await publishLiveProjectForUser(userId, {
      title: "t".repeat(121),
      targetUrl: "example.com/page",
      clientRequestId: randomUUID(),
    });
    expect(longTitle.kind).toBe("error");
    if (longTitle.kind === "error") {
      expect(longTitle.fieldErrors.title).toBeTruthy();
    }

    const longImageTitle = await publishImageProjectForUser(userId, {
      stagingKey: `staging/${userId}/${randomUUID()}.png`,
      clientRequestId: randomUUID(),
      title: "t".repeat(121),
    });
    expect(longImageTitle.kind).toBe("error");
    if (longImageTitle.kind === "error") {
      expect(longImageTitle.fieldErrors.title).toBeTruthy();
    }
  });

  it("lists only the signed in user projects, newest first, with no secrets", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const otherId = await makeUser();

    const olderWeb = await prisma.project.create({
      data: {
        ownerId: userId,
        status: "PUBLISHED",
        tokenHash: tokenHashFor(`older-${userId}`),
        title: "Old pricing",
        targetUrl: "https://example.com/old",
        framingAllowed: true,
        framingCheckedAt: new Date("2026-01-01T00:00:00.000Z"),
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    const newerImage = await prisma.project.create({
      data: {
        ownerId: userId,
        status: "PUBLISHED",
        tokenHash: tokenHashFor(`newer-${userId}`),
        title: "Front photo",
        targetUrl: "https://example.com/visit",
        imageStorageKey: `images/${userId}/front.png`,
        imageFileName: "front.png",
        imageContentType: "image/png",
        imageSizeBytes: 42,
        imageWidth: 12,
        imageHeight: 8,
        createdAt: new Date("2026-02-01T00:00:00.000Z"),
      },
    });
    const draft = await prisma.project.create({
      data: {
        ownerId: userId,
        status: "DRAFT",
        tokenHash: null,
        title: "Draft idea",
        createdAt: new Date("2026-03-01T00:00:00.000Z"),
      },
    });
    await prisma.project.create({
      data: {
        ownerId: otherId,
        status: "PUBLISHED",
        tokenHash: tokenHashFor(`other-${otherId}`),
        title: "Someone else page",
        targetUrl: "https://elsewhere.example/newest",
        framingAllowed: true,
        framingCheckedAt: new Date("2026-04-01T00:00:00.000Z"),
        createdAt: new Date("2026-04-01T00:00:00.000Z"),
      },
    });

    const result = await listProjectsForUser(userId);
    expect(result.items.map((item) => item.id)).toEqual([draft.id, newerImage.id, olderWeb.id]);
    expect(result.items[0]).toMatchObject({
      title: "Draft idea",
      status: "DRAFT",
      surface: "LIVE",
      targetLabel: "",
    });
    expect(result.items[1]).toMatchObject({
      title: "Front photo",
      status: "PUBLISHED",
      surface: "IMAGE",
      targetLabel: "https://example.com/visit",
    });
    expect(result.items[2]).toMatchObject({
      title: "Old pricing",
      surface: "LIVE",
      targetLabel: "https://example.com/old",
    });
    expect(Object.keys(result.items[0] ?? {}).sort()).toEqual([
      "createdAt",
      "id",
      "status",
      "surface",
      "targetLabel",
      "title",
    ]);
    const serialised = JSON.stringify(result.items);
    expect(serialised).not.toContain("tokenHash");
    expect(serialised).not.toContain(tokenHashFor(`newer-${userId}`));
    expect(serialised).not.toContain(`images/${userId}/front.png`);
    expect(result.nextCursor).toBeUndefined();
  });

  it("returns an empty list with no cursor for a user with no projects", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const result = await listProjectsForUser(userId);
    expect(result.items).toEqual([]);
    expect(result.nextCursor).toBeUndefined();
  });

  it("caps the first page at 100 rows and continues past them with the cursor", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const base = new Date("2026-01-01T00:00:00.000Z");
    await prisma.project.createMany({
      data: Array.from({ length: 101 }, (_, index) => ({
        ownerId: userId,
        status: "PUBLISHED" as const,
        tokenHash: tokenHashFor(`padded-${userId}-${index}`),
        title: `Padded ${index}`,
        targetUrl: "https://example.com/padded",
        framingAllowed: true,
        framingCheckedAt: base,
        createdAt: new Date(base.getTime() + index * 60_000),
      })),
    });

    const firstPage = await listProjectsForUser(userId);
    expect(firstPage.items).toHaveLength(100);
    expect(firstPage.items[0]?.title).toBe("Padded 100");
    expect(firstPage.nextCursor).toBeTruthy();

    const secondPage = await listProjectsForUser(userId, firstPage.nextCursor);
    expect(secondPage.items.map((item) => item.title)).toEqual(["Padded 0"]);
    expect(secondPage.nextCursor).toBeUndefined();

    const firstIds = new Set(firstPage.items.map((item) => item.id));
    expect(secondPage.items.some((item) => firstIds.has(item.id))).toBe(false);
  });

  it("saves no row when the staged object is missing or cannot be read", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const missingUser = await makeUser();
    const missingKey = `staging/${missingUser}/${randomUUID()}.png`;
    const missing = await publishImageProjectForUser(
      missingUser,
      {
        stagingKey: missingKey,
        clientRequestId: randomUUID(),
        title: "Gone",
        fileName: "gone.png",
      },
      fakeStorage({}).port,
    );
    expect(missing.kind).toBe("error");
    expect(await prisma.project.count({ where: { ownerId: missingUser } })).toBe(0);

    const unreadableUser = await makeUser();
    const unreadableKey = `staging/${unreadableUser}/${randomUUID()}.png`;
    const unreadable = await publishImageProjectForUser(
      unreadableUser,
      {
        stagingKey: unreadableKey,
        clientRequestId: randomUUID(),
        title: "Gone",
        fileName: "gone.png",
      },
      fakeStorage({ [unreadableKey]: await sampleBytes("png") }, { failRead: true }).port,
    );
    expect(unreadable.kind).toBe("error");
    if (unreadable.kind === "error") {
      expect(unreadable.formError).toMatch(/could not read that upload/);
    }
    expect(await prisma.project.count({ where: { ownerId: unreadableUser } })).toBe(0);
  });

  it("saves no row when the stored bytes grow past the size limit", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const stagingKey = `staging/${userId}/${randomUUID()}.png`;
    const fake = fakeStorage({ [stagingKey]: new Uint8Array(IMAGE_MAX_BYTES + 1) });
    const result = await publishImageProjectForUser(
      userId,
      { stagingKey, clientRequestId: randomUUID(), title: "Huge", fileName: "huge.png" },
      fake.port,
    );
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.formError).toMatch(/too large/);
    }
    expect(fake.copies).toHaveLength(0);
    expect(await prisma.project.count({ where: { ownerId: userId } })).toBe(0);
  });

  it("saves no row when the stored bytes do not match the claimed type", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const stagingKey = `staging/${userId}/${randomUUID()}.png`;
    const fake = fakeStorage({ [stagingKey]: await sampleBytes("jpeg") });
    const result = await publishImageProjectForUser(
      userId,
      { stagingKey, clientRequestId: randomUUID(), title: "Pretend", fileName: "pretend.png" },
      fake.port,
    );
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.formError).toMatch(/not a PNG, JPEG, or WebP/);
    }
    expect(fake.copies).toHaveLength(0);
    expect(await prisma.project.count({ where: { ownerId: userId } })).toBe(0);
  });

  it("saves no row when the verified copy step fails", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const stagingKey = `staging/${userId}/${randomUUID()}.png`;
    const fake = fakeStorage({ [stagingKey]: await sampleBytes("png") }, { failCopy: true });
    const result = await publishImageProjectForUser(
      userId,
      { stagingKey, clientRequestId: randomUUID(), title: "Photo", fileName: "photo.png" },
      fake.port,
    );
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.formError).toMatch(/could not save that image/);
    }
    expect(await prisma.project.count({ where: { ownerId: userId } })).toBe(0);
  });

  it("still publishes when removing the staged object fails afterwards", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const objectId = randomUUID();
    const stagingKey = `staging/${userId}/${objectId}.png`;
    const finalKey = `images/${userId}/${objectId}.png`;
    const fake = fakeStorage({ [stagingKey]: await sampleBytes("png") }, { failDelete: true });
    const result = await publishImageProjectForUser(
      userId,
      { stagingKey, clientRequestId: randomUUID(), title: "Photo", fileName: "photo.png" },
      fake.port,
    );
    expect(result.kind).toBe("published");
    expect(await prisma.project.count({ where: { ownerId: userId } })).toBe(1);
    expect(fake.objects.has(finalKey)).toBe(true);
    expect(fake.objects.has(stagingKey)).toBe(true);
  });
});
