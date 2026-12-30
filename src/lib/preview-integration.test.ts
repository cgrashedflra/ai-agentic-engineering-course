import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FramingCheckOutcome } from "./framing-check";
import { createPublicToken, hashPublicToken } from "./public-token";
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
  loadDraftProjectForUser,
  publishImageProjectForUser,
  publishLiveProjectForUser,
  saveLiveDraftForUser,
} = await import("./projects");
const {
  checkLegacyProjectByOwnerId,
  checkLegacyProjectByToken,
  readPreviewByToken,
  resolveOwnerPreview,
} = await import("./preview");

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

async function makeUser(name = "Preview Owner"): Promise<string> {
  const id = randomUUID();
  createdUserIds.push(id);
  await prisma.user.create({ data: { id, name, email: `preview-${id}@example.com` } });
  return id;
}

function fakeStorage(initial: Record<string, Uint8Array>) {
  const objects = new Map(Object.entries(initial));
  const port: StoragePort = {
    async readObjectBytes(key) {
      return objects.get(key) ?? null;
    },
    async copyObject(source, destination) {
      const bytes = objects.get(source);
      if (!bytes) {
        throw new Error("missing source");
      }
      objects.set(destination, bytes);
    },
    async deleteObject(key) {
      objects.delete(key);
    },
  };
  return { objects, port };
}

async function samplePng(width = 12, height = 8): Promise<Uint8Array> {
  const buffer = await sharp({
    create: { width, height, channels: 3, background: { r: 255, g: 106, b: 31 } },
  })
    .png()
    .toBuffer();
  return new Uint8Array(buffer);
}

const refusedFraming = async (): Promise<FramingCheckOutcome> => ({
  usable: false,
  arrived: true,
  reasonCode: "FRAMING_REFUSED",
});
const silentFraming = async (): Promise<FramingCheckOutcome> => ({
  usable: false,
  arrived: false,
  reasonCode: "UNREACHABLE",
});
const usableFraming = async (): Promise<FramingCheckOutcome> => ({
  usable: true,
  arrived: true,
  reasonCode: null,
});

describe("preview reads, legacy checks, drafts, and publishing against the real database", () => {
  it("reads a legacy project as checking, then stores the first ruling once", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const { token, tokenHash } = createPublicToken();
    const project = await prisma.project.create({
      data: {
        ownerId: userId,
        status: "PUBLISHED",
        tokenHash,
        title: "Legacy page",
        targetUrl: "https://example.com/legacy",
      },
    });
    const root = await prisma.comment.create({
      data: {
        projectId: project.id,
        authorKind: "CLIENT",
        authorName: "Ada Client",
        body: "Please look here",
        pinX: 0.25,
        pinY: 0.5,
      },
    });
    await prisma.comment.create({
      data: {
        projectId: project.id,
        parentId: root.id,
        authorKind: "SHARER",
        authorUserId: userId,
        authorName: "Preview Owner",
        body: "On it",
      },
    });

    const before = await readPreviewByToken(token);
    expect(before?.mode).toBe("checking");
    expect(before?.threads).toHaveLength(1);
    expect(before?.threads[0]?.replies).toHaveLength(1);
    expect(before?.people.map((person) => person.name)).toEqual(["Preview Owner", "Ada Client"]);
    expect(before?.people[0]?.isOwner).toBe(true);
    expect(JSON.stringify(before)).not.toContain(tokenHash);
    expect(JSON.stringify(before?.people)).not.toContain(userId);
    expect(JSON.stringify(before?.threads)).not.toContain(userId);

    const inconclusive = await checkLegacyProjectByToken(token, silentFraming);
    expect(inconclusive.mode).toBe("inconclusive");
    const stored = await prisma.project.findUnique({ where: { id: project.id } });
    expect(stored?.framingAllowed).toBeNull();
    expect(stored?.framingCheckedAt).toBeNull();
    expect(stored?.framingReason).toBeNull();

    const ruled = await checkLegacyProjectByToken(token, usableFraming);
    expect(ruled.mode).toBe("embed");
    const after = await prisma.project.findUnique({ where: { id: project.id } });
    expect(after?.framingAllowed).toBe(true);
    expect(after?.framingCheckedAt).toBeInstanceOf(Date);

    const again = await checkLegacyProjectByToken(token, refusedFraming);
    expect(again.mode).toBe("embed");
  });

  it("returns not found for an unknown token and stores a refused ruling as cannotShow", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    expect(await readPreviewByToken("unknown-token-value")).toBeNull();
    expect((await checkLegacyProjectByToken("unknown-token-value", usableFraming)).mode).toBe(
      "notFound",
    );

    const userId = await makeUser();
    const { token, tokenHash } = createPublicToken();
    await prisma.project.create({
      data: {
        ownerId: userId,
        status: "PUBLISHED",
        tokenHash,
        title: "Blocked page",
        targetUrl: "https://example.com/blocked",
      },
    });
    const ruled = await checkLegacyProjectByToken(token, refusedFraming);
    expect(ruled.mode).toBe("cannotShow");
    const preview = await readPreviewByToken(token);
    expect(preview?.mode).toBe("cannotShow");
    expect(preview?.framingReason).toBe("FRAMING_REFUSED");
    expect(hashPublicToken(token)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("checks a legacy project by owner id only for its owner", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const strangerId = await makeUser("Stranger");
    const { tokenHash } = createPublicToken();
    const project = await prisma.project.create({
      data: {
        ownerId: userId,
        status: "PUBLISHED",
        tokenHash,
        title: "Owner checked page",
        targetUrl: "https://example.com/owner-checked",
      },
    });

    const stranger = await checkLegacyProjectByOwnerId(strangerId, project.id, usableFraming);
    expect(stranger.mode).toBe("notFound");
    const untouched = await prisma.project.findUnique({ where: { id: project.id } });
    expect(untouched?.framingAllowed).toBeNull();

    const owned = await checkLegacyProjectByOwnerId(userId, project.id, usableFraming);
    expect(owned.mode).toBe("embed");
    const stored = await prisma.project.findUnique({ where: { id: project.id } });
    expect(stored?.framingAllowed).toBe(true);
  });

  it("saves no row for a blocked live publish, saves that attempt as a draft, then publishes it as an image project", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const clientRequestId = randomUUID();
    const blocked = await publishLiveProjectForUser(
      userId,
      { targetUrl: "https://framed.example/page", title: "Framed", clientRequestId },
      refusedFraming,
    );
    expect(blocked.kind).toBe("checkFailed");
    if (blocked.kind === "checkFailed") {
      expect(blocked.reasonCode).toBe("FRAMING_REFUSED");
      expect(blocked.targetUrl).toBe("https://framed.example/page");
      expect(blocked.title).toBe("Framed");
    }
    expect(await prisma.project.count({ where: { ownerId: userId } })).toBe(0);

    const draftSaved = await saveLiveDraftForUser(
      userId,
      { targetUrl: "https://framed.example/page", title: "Framed", clientRequestId },
      refusedFraming,
    );
    expect(draftSaved.kind).toBe("draftSaved");
    if (draftSaved.kind !== "draftSaved") {
      return;
    }
    const draftRow = await prisma.project.findUnique({ where: { id: draftSaved.projectId } });
    expect(draftRow?.status).toBe("DRAFT");
    expect(draftRow?.tokenHash).toBeNull();
    expect(draftRow?.framingAllowed).toBe(false);
    expect(draftRow?.framingReason).toBe("FRAMING_REFUSED");

    const objectId = randomUUID();
    const stagingKey = `staging/${userId}/${objectId}.png`;
    const fake = fakeStorage({ [stagingKey]: await samplePng() });
    const withImage = await publishImageProjectForUser(
      userId,
      {
        stagingKey,
        clientRequestId,
        projectId: draftSaved.projectId,
        targetUrl: "https://framed.example/page",
        title: "Framed",
        fileName: "page.png",
      },
      fake.port,
    );
    expect(withImage.kind).toBe("published");
    const rows = await prisma.project.findMany({ where: { ownerId: userId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("PUBLISHED");
    expect(rows[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]?.framingAllowed).toBeNull();
    expect(rows[0]?.framingReason).toBeNull();
    expect(rows[0]?.imageStorageKey).toBe(`images/${userId}/${objectId}.png`);
    expect(rows[0]?.imageWidth).toBe(12);
    expect(fake.objects.has(stagingKey)).toBe(false);

    const retry = await publishLiveProjectForUser(
      userId,
      { targetUrl: "https://framed.example/page", title: "Framed", clientRequestId },
      refusedFraming,
    );
    expect(retry.kind).toBe("alreadyPublished");
    expect(await prisma.project.count({ where: { ownerId: userId } })).toBe(1);
  });

  it("updates a draft ruling on a failed live publish from the finish form, then publishes live when it passes", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const clientRequestId = randomUUID();
    const saved = await saveLiveDraftForUser(userId, {
      title: "Idea page",
      clientRequestId,
    });
    expect(saved.kind).toBe("draftSaved");
    if (saved.kind !== "draftSaved") {
      return;
    }

    const failed = await publishLiveProjectForUser(
      userId,
      {
        targetUrl: "https://blocked.example/page",
        title: "Idea page",
        clientRequestId,
        projectId: saved.projectId,
      },
      refusedFraming,
    );
    expect(failed.kind).toBe("checkFailed");
    if (failed.kind === "checkFailed") {
      expect(failed.projectId).toBe(saved.projectId);
    }
    const draftAfterFail = await prisma.project.findUnique({ where: { id: saved.projectId } });
    expect(draftAfterFail?.status).toBe("DRAFT");
    expect(draftAfterFail?.framingAllowed).toBe(false);
    expect(draftAfterFail?.framingReason).toBe("FRAMING_REFUSED");
    expect(draftAfterFail?.tokenHash).toBeNull();

    const published = await publishLiveProjectForUser(
      userId,
      {
        targetUrl: "https://open.example/page",
        title: "Idea page",
        clientRequestId,
        projectId: saved.projectId,
      },
      usableFraming,
    );
    expect(published.kind).toBe("published");
    const row = await prisma.project.findUnique({ where: { id: saved.projectId } });
    expect(row?.status).toBe("PUBLISHED");
    expect(row?.targetUrl).toBe("https://open.example/page");
    expect(row?.framingAllowed).toBe(true);
    expect(row?.framingReason).toBeNull();
    expect(row?.imageStorageKey).toBeNull();
  });

  it("keeps drafts unsharable and opens the published project only for its owner by number", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const strangerId = await makeUser("Stranger");
    const clientRequestId = randomUUID();

    const saved = await saveLiveDraftForUser(userId, {
      title: "Secret draft",
      clientRequestId,
    });
    expect(saved.kind).toBe("draftSaved");
    if (saved.kind !== "draftSaved") {
      return;
    }

    expect((await resolveOwnerPreview(userId, saved.projectId)).kind).toBe("draft");
    expect((await resolveOwnerPreview(strangerId, saved.projectId)).kind).toBe("notFound");
    expect(await loadDraftProjectForUser(strangerId, saved.projectId)).toBeNull();
    const loadedDraft = await loadDraftProjectForUser(userId, saved.projectId);
    expect(loadedDraft?.title).toBe("Secret draft");

    const objectId = randomUUID();
    const stagingKey = `staging/${userId}/${objectId}.png`;
    const fake = fakeStorage({ [stagingKey]: await samplePng(20, 10) });
    const published = await publishImageProjectForUser(
      userId,
      {
        stagingKey,
        clientRequestId,
        projectId: saved.projectId,
        title: "Secret draft",
        fileName: "shot.png",
      },
      fake.port,
    );
    expect(published.kind).toBe("published");
    if (published.kind !== "published") {
      return;
    }

    const owned = await resolveOwnerPreview(userId, saved.projectId);
    expect(owned.kind).toBe("published");
    if (owned.kind === "published") {
      expect(owned.data.mode).toBe("image");
      expect(owned.data.title).toBe("Secret draft");
      expect(owned.data.imageStorageKey).toBe(`images/${userId}/${objectId}.png`);
    }
    expect((await resolveOwnerPreview(strangerId, saved.projectId)).kind).toBe("notFound");
    expect(await loadDraftProjectForUser(userId, saved.projectId)).toBeNull();

    const publicToken = published.publicUrl.split("/r/").pop() ?? "";
    expect(publicToken.length).toBeGreaterThan(20);
    const publicPreview = await readPreviewByToken(publicToken);
    expect(publicPreview?.mode).toBe("image");
    expect(publicPreview?.title).toBe("Secret draft");
  });

  it("publishing a draft as live clears an attached image group", async (ctx) => {
    if (!dbReady) {
      ctx.skip();
      return;
    }
    const userId = await makeUser();
    const clientRequestId = randomUUID();
    const objectId = randomUUID();
    const stagingKey = `staging/${userId}/${objectId}.png`;
    const fake = fakeStorage({ [stagingKey]: await samplePng() });

    const { saveImageDraftForUser } = await import("./projects");
    const saved = await saveImageDraftForUser(
      userId,
      {
        stagingKey,
        clientRequestId,
        title: "Switch sides",
        targetUrl: "https://open.example/page",
        fileName: "shot.png",
      },
      fake.port,
    );
    expect(saved.kind).toBe("draftSaved");
    if (saved.kind !== "draftSaved") {
      return;
    }
    const withImage = await prisma.project.findUnique({ where: { id: saved.projectId } });
    expect(withImage?.imageStorageKey).toBe(`images/${userId}/${objectId}.png`);

    const published = await publishLiveProjectForUser(
      userId,
      {
        targetUrl: "https://open.example/page",
        title: "Switch sides",
        clientRequestId,
        projectId: saved.projectId,
      },
      usableFraming,
    );
    expect(published.kind).toBe("published");
    const row = await prisma.project.findUnique({ where: { id: saved.projectId } });
    expect(row?.status).toBe("PUBLISHED");
    expect(row?.imageStorageKey).toBeNull();
    expect(row?.imageFileName).toBeNull();
    expect(row?.framingAllowed).toBe(true);
  });
});
