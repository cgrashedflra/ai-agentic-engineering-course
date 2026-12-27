import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IMAGE_MAX_BYTES } from "./links-shared";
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
const { confirmImageLinkForUser, createWebLinkForUser, listLinksForUser } = await import("./links");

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
  options: { failRead?: boolean; failCopy?: boolean; failDelete?: boolean } = {},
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

describe("link creation against the real database with stubbed storage", () => {
  it("creates a web link once and treats a retry as already created", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const clientRequestId = randomUUID();
    const first = await createWebLinkForUser(userId, {
      targetUrl: "example.com/pricing",
      clientRequestId,
    });
    expect(first.kind).toBe("created");
    if (first.kind === "created") {
      expect(first.publicUrl).toMatch(/\/r\/[A-Za-z0-9_-]{43}$/);
    }
    const second = await createWebLinkForUser(userId, {
      targetUrl: "example.com/pricing",
      clientRequestId,
    });
    expect(second.kind).toBe("alreadyCreated");
    const rows = await prisma.shareLink.findMany({ where: { ownerId: userId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.targetUrl).toBe("https://example.com/pricing");
    expect(rows[0]?.title).toBe("example.com");
    expect(rows[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("confirms an image link from the stored bytes, then treats a retry as already created", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const objectId = randomUUID();
    const stagingKey = `staging/${userId}/${objectId}.png`;
    const png = await sharp({
      create: { width: 12, height: 8, channels: 3, background: { r: 255, g: 106, b: 31 } },
    })
      .png()
      .toBuffer();
    const fake = fakeStorage({ [stagingKey]: new Uint8Array(png) });
    const clientRequestId = randomUUID();

    const first = await confirmImageLinkForUser(
      userId,
      { stagingKey, clientRequestId, fileName: "Sample Photo.PNG" },
      fake.port,
    );
    expect(first.kind).toBe("created");

    const row = await prisma.shareLink.findFirst({ where: { ownerId: userId } });
    expect(row?.targetKind).toBe("IMAGE");
    expect(row?.imageStorageKey).toBe(`images/${userId}/${objectId}.png`);
    expect(row?.imageWidth).toBe(12);
    expect(row?.imageHeight).toBe(8);
    expect(row?.imageSizeBytes).toBe(png.length);
    expect(row?.imageContentType).toBe("image/png");
    expect(row?.title).toBe("Sample Photo");
    expect(fake.objects.has(stagingKey)).toBe(false);
    expect(fake.objects.has(`images/${userId}/${objectId}.png`)).toBe(true);

    const second = await confirmImageLinkForUser(
      userId,
      { stagingKey, clientRequestId, fileName: "Sample Photo.PNG" },
      fake.port,
    );
    expect(second.kind).toBe("alreadyCreated");
    expect(fake.copies).toHaveLength(1);
    const rows = await prisma.shareLink.findMany({ where: { ownerId: userId } });
    expect(rows).toHaveLength(1);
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
    const result = await confirmImageLinkForUser(
      userId,
      { stagingKey, clientRequestId: randomUUID(), fileName: "fake.png" },
      fake.port,
    );
    expect(result.kind).toBe("error");
    expect(fake.copies).toHaveLength(0);
    const rows = await prisma.shareLink.findMany({ where: { ownerId: userId } });
    expect(rows).toHaveLength(0);
  });

  it("refuses to confirm another sharer staging key", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const ownerId = await makeUser();
    const otherId = await makeUser();
    const stagingKey = `staging/${ownerId}/${randomUUID()}.png`;
    const fake = fakeStorage({ [stagingKey]: new Uint8Array([1, 2, 3]) });
    const result = await confirmImageLinkForUser(
      otherId,
      { stagingKey, clientRequestId: randomUUID(), fileName: "x.png" },
      fake.port,
    );
    expect(result.kind).toBe("error");
    const rows = await prisma.shareLink.findMany({ where: { ownerId: otherId } });
    expect(rows).toHaveLength(0);
  });

  // covers: AC-7
  it("keeps a typed title and uses the host title when the typed title is only spaces", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const typed = await createWebLinkForUser(userId, {
      title: "  Pricing page  ",
      targetUrl: "example.com/pricing",
      clientRequestId: randomUUID(),
    });
    expect(typed.kind).toBe("created");

    const blank = await createWebLinkForUser(userId, {
      title: "   ",
      targetUrl: "www.example.com/help",
      clientRequestId: randomUUID(),
    });
    expect(blank.kind).toBe("created");

    const rows = await prisma.shareLink.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: "asc" },
    });
    expect(rows.map((row) => row.title)).toEqual(["Pricing page", "example.com"]);
  });

  // covers: AC-7, AC-9
  it("treats the same attempt id as separate work for two different sharers", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const firstUser = await makeUser();
    const secondUser = await makeUser();
    const clientRequestId = randomUUID();

    const first = await createWebLinkForUser(firstUser, {
      targetUrl: "example.com/shared-attempt",
      clientRequestId,
    });
    const second = await createWebLinkForUser(secondUser, {
      targetUrl: "example.com/shared-attempt",
      clientRequestId,
    });

    expect(first.kind).toBe("created");
    expect(second.kind).toBe("created");
    if (first.kind === "created" && second.kind === "created") {
      expect(second.linkId).not.toBe(first.linkId);
      expect(second.publicUrl).not.toBe(first.publicUrl);
    }
    expect(await prisma.shareLink.count({ where: { ownerId: firstUser } })).toBe(1);
    expect(await prisma.shareLink.count({ where: { ownerId: secondUser } })).toBe(1);
  });

  // covers: AC-7, AC-11
  it("rejects bad web and image input on the server before any row work starts", async () => {
    const userId = randomUUID();
    const badScheme = await createWebLinkForUser(userId, {
      targetUrl: "ftp://example.com",
      clientRequestId: randomUUID(),
    });
    expect(badScheme.kind).toBe("error");
    if (badScheme.kind === "error") {
      expect(badScheme.fieldErrors.targetUrl).toBeTruthy();
    }

    const longTitle = await createWebLinkForUser(userId, {
      title: "t".repeat(121),
      targetUrl: "example.com/page",
      clientRequestId: randomUUID(),
    });
    expect(longTitle.kind).toBe("error");
    if (longTitle.kind === "error") {
      expect(longTitle.fieldErrors.title).toBeTruthy();
    }

    const longImageTitle = await confirmImageLinkForUser(userId, {
      stagingKey: `staging/${userId}/${randomUUID()}.png`,
      clientRequestId: randomUUID(),
      title: "t".repeat(121),
    });
    expect(longImageTitle.kind).toBe("error");
    if (longImageTitle.kind === "error") {
      expect(longImageTitle.fieldErrors.title).toBeTruthy();
    }
  });

  // covers: AC-8, AC-11
  it("refuses a staging key that belongs to another sharer before reading storage", async () => {
    const userId = randomUUID();
    const otherId = randomUUID();
    const result = await confirmImageLinkForUser(
      userId,
      {
        stagingKey: `staging/${otherId}/${randomUUID()}.png`,
        clientRequestId: randomUUID(),
        fileName: "x.png",
      },
      fakeStorage({}).port,
    );
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.formError).toMatch(/does not belong to you/);
    }
  });

  // covers: AC-9
  it("lists only the signed in sharer links, newest first, with words a person can read", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const otherId = await makeUser();

    const olderWeb = await prisma.shareLink.create({
      data: {
        ownerId: userId,
        tokenHash: tokenHashFor(`older-${userId}`),
        title: "Old pricing",
        targetKind: "LIVE_PAGE",
        targetUrl: "https://example.com/old",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    const newerImage = await prisma.shareLink.create({
      data: {
        ownerId: userId,
        tokenHash: tokenHashFor(`newer-${userId}`),
        title: "Front photo",
        targetKind: "IMAGE",
        imageStorageKey: `images/${userId}/front.png`,
        imageFileName: "front.png",
        imageContentType: "image/png",
        imageSizeBytes: 42,
        imageWidth: 12,
        imageHeight: 8,
        createdAt: new Date("2026-02-01T00:00:00.000Z"),
      },
    });
    await prisma.shareLink.create({
      data: {
        ownerId: otherId,
        tokenHash: tokenHashFor(`other-${otherId}`),
        title: "Someone else page",
        targetKind: "LIVE_PAGE",
        targetUrl: "https://elsewhere.example/newest",
        createdAt: new Date("2026-03-01T00:00:00.000Z"),
      },
    });

    const result = await listLinksForUser(userId);
    expect(result.items.map((item) => item.id)).toEqual([newerImage.id, olderWeb.id]);
    expect(result.items[0]).toMatchObject({
      title: "Front photo",
      targetKind: "IMAGE",
      targetLabel: "front.png",
    });
    expect(result.items[1]).toMatchObject({
      title: "Old pricing",
      targetKind: "LIVE_PAGE",
      targetLabel: "https://example.com/old",
    });
    expect(Object.keys(result.items[0] ?? {}).sort()).toEqual([
      "createdAt",
      "id",
      "targetKind",
      "targetLabel",
      "title",
    ]);
    const serialised = JSON.stringify(result.items);
    expect(serialised).not.toContain("tokenHash");
    expect(serialised).not.toContain(tokenHashFor(`newer-${userId}`));
    expect(serialised).not.toContain(`images/${userId}/front.png`);
    expect(result.nextCursor).toBeUndefined();
  });

  // covers: AC-9
  it("shows the target words as the title when a stored row has no title", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    await prisma.shareLink.create({
      data: {
        ownerId: userId,
        tokenHash: tokenHashFor(`untitled-${userId}`),
        title: null,
        targetKind: "LIVE_PAGE",
        targetUrl: "https://example.com/untitled",
      },
    });

    const result = await listLinksForUser(userId);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.title).toBe("https://example.com/untitled");
  });

  // covers: AC-9
  it("returns an empty list with no cursor for a sharer with no links", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const result = await listLinksForUser(userId);
    expect(result.items).toEqual([]);
    expect(result.nextCursor).toBeUndefined();
  });

  // covers: AC-9
  it("caps the first page at 100 rows and continues past them with the cursor", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const base = new Date("2026-01-01T00:00:00.000Z");
    await prisma.shareLink.createMany({
      data: Array.from({ length: 101 }, (_, index) => ({
        ownerId: userId,
        tokenHash: tokenHashFor(`padded-${userId}-${index}`),
        title: `Padded ${index}`,
        targetKind: "LIVE_PAGE" as const,
        targetUrl: "https://example.com/padded",
        createdAt: new Date(base.getTime() + index * 60_000),
      })),
    });

    const firstPage = await listLinksForUser(userId);
    expect(firstPage.items).toHaveLength(100);
    expect(firstPage.items[0]?.title).toBe("Padded 100");
    expect(firstPage.nextCursor).toBeTruthy();

    const secondPage = await listLinksForUser(userId, firstPage.nextCursor);
    expect(secondPage.items.map((item) => item.title)).toEqual(["Padded 0"]);
    expect(secondPage.nextCursor).toBeUndefined();

    const firstIds = new Set(firstPage.items.map((item) => item.id));
    expect(secondPage.items.some((item) => firstIds.has(item.id))).toBe(false);
  });

  // covers: AC-8
  it("saves no row when the staged object is missing or cannot be read", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const missingUser = await makeUser();
    const missingKey = `staging/${missingUser}/${randomUUID()}.png`;
    const missing = await confirmImageLinkForUser(
      missingUser,
      { stagingKey: missingKey, clientRequestId: randomUUID(), fileName: "gone.png" },
      fakeStorage({}).port,
    );
    expect(missing.kind).toBe("error");
    expect(await prisma.shareLink.count({ where: { ownerId: missingUser } })).toBe(0);

    const unreadableUser = await makeUser();
    const unreadableKey = `staging/${unreadableUser}/${randomUUID()}.png`;
    const unreadable = await confirmImageLinkForUser(
      unreadableUser,
      { stagingKey: unreadableKey, clientRequestId: randomUUID(), fileName: "gone.png" },
      fakeStorage({ [unreadableKey]: await sampleBytes("png") }, { failRead: true }).port,
    );
    expect(unreadable.kind).toBe("error");
    if (unreadable.kind === "error") {
      expect(unreadable.formError).toMatch(/could not read that upload/);
    }
    expect(await prisma.shareLink.count({ where: { ownerId: unreadableUser } })).toBe(0);
  });

  // covers: AC-8
  it("saves no row when the stored bytes grow past the size limit", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const stagingKey = `staging/${userId}/${randomUUID()}.png`;
    const fake = fakeStorage({ [stagingKey]: new Uint8Array(IMAGE_MAX_BYTES + 1) });
    const result = await confirmImageLinkForUser(
      userId,
      { stagingKey, clientRequestId: randomUUID(), fileName: "huge.png" },
      fake.port,
    );
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.formError).toMatch(/too large/);
    }
    expect(fake.copies).toHaveLength(0);
    expect(await prisma.shareLink.count({ where: { ownerId: userId } })).toBe(0);
  });

  // covers: AC-8
  it("saves no row when the stored bytes do not match the claimed type", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const stagingKey = `staging/${userId}/${randomUUID()}.png`;
    const fake = fakeStorage({ [stagingKey]: await sampleBytes("jpeg") });
    const result = await confirmImageLinkForUser(
      userId,
      { stagingKey, clientRequestId: randomUUID(), fileName: "pretend.png" },
      fake.port,
    );
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.formError).toMatch(/not a PNG, JPEG, or WebP/);
    }
    expect(fake.copies).toHaveLength(0);
    expect(await prisma.shareLink.count({ where: { ownerId: userId } })).toBe(0);
  });

  // covers: AC-8
  it("saves no row when the verified copy step fails", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const stagingKey = `staging/${userId}/${randomUUID()}.png`;
    const fake = fakeStorage({ [stagingKey]: await sampleBytes("png") }, { failCopy: true });
    const result = await confirmImageLinkForUser(
      userId,
      { stagingKey, clientRequestId: randomUUID(), fileName: "photo.png" },
      fake.port,
    );
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.formError).toMatch(/could not save that image/);
    }
    expect(await prisma.shareLink.count({ where: { ownerId: userId } })).toBe(0);
  });

  // covers: AC-8
  it("still saves the link when removing the staged object fails afterwards", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const objectId = randomUUID();
    const stagingKey = `staging/${userId}/${objectId}.png`;
    const finalKey = `images/${userId}/${objectId}.png`;
    const fake = fakeStorage({ [stagingKey]: await sampleBytes("png") }, { failDelete: true });
    const result = await confirmImageLinkForUser(
      userId,
      { stagingKey, clientRequestId: randomUUID(), fileName: "photo.png" },
      fake.port,
    );
    expect(result.kind).toBe("created");
    expect(await prisma.shareLink.count({ where: { ownerId: userId } })).toBe(1);
    expect(fake.objects.has(finalKey)).toBe(true);
    expect(fake.objects.has(stagingKey)).toBe(true);
  });
});
