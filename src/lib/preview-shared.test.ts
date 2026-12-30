import { describe, expect, it } from "vitest";
import {
  buildThreads,
  derivePeople,
  derivePreviewMode,
  offsetPins,
  pinAccessibleName,
  relativeTimeWords,
} from "./preview-shared";

describe("preview mode derivation", () => {
  it("maps stored facts to each center mode in order", () => {
    expect(derivePreviewMode({ hasImage: true, framingAllowed: null })).toBe("image");
    expect(derivePreviewMode({ hasImage: true, framingAllowed: false })).toBe("image");
    expect(derivePreviewMode({ hasImage: false })).toBe("cannotShow");
    expect(derivePreviewMode({ hasImage: false, framingAllowed: null })).toBe("cannotShow");
    expect(derivePreviewMode({ hasImage: false, framingAllowed: true })).toBe("embed");
    expect(derivePreviewMode({ hasImage: false, framingAllowed: false })).toBe("cannotShow");
  });
});

describe("thread building", () => {
  it("nests replies under their pin root in posting order", () => {
    const threads = buildThreads([
      {
        id: "root1",
        authorKind: "CLIENT",
        authorName: "Ada",
        body: "First",
        pinX: 0.2,
        pinY: 0.3,
        status: "OPEN",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "reply1",
        parentId: "root1",
        authorKind: "SHARER",
        authorName: "Sam",
        body: "Thanks",
        pinX: null,
        pinY: null,
        status: "OPEN",
        createdAt: "2026-01-01T00:01:00.000Z",
      },
      {
        id: "root2",
        authorKind: "CLIENT",
        authorName: "Ada",
        body: "Second",
        pinX: 0.6,
        pinY: 0.4,
        status: "RESOLVED",
        createdAt: "2026-01-01T00:02:00.000Z",
      },
    ]);
    expect(threads.map((thread) => thread.id)).toEqual(["root1", "root2"]);
    expect(threads[0]?.replies.map((reply) => reply.id)).toEqual(["reply1"]);
    expect(threads[1]?.replies).toEqual([]);
  });
});

describe("pin accessible names", () => {
  it("carries kind word, author name, reply count, and status word", () => {
    expect(
      pinAccessibleName({
        authorKind: "CLIENT",
        authorName: "Ada",
        replyCount: 1,
        status: "OPEN",
      }),
    ).toBe("Client Ada, 1 reply, Open");
    expect(
      pinAccessibleName({
        authorKind: "SHARER",
        authorName: "Sam",
        replyCount: 3,
        status: "RESOLVED",
      }),
    ).toBe("Sharer Sam, 3 replies, Resolved");
  });
});

describe("people derivation", () => {
  it("puts the owner first, merges owner comments, and groups clients by trimmed name", () => {
    const people = derivePeople({ userId: "owner-1", name: "Sam Owner" }, [
      {
        authorKind: "CLIENT",
        authorName: "  Ada  ",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      {
        authorKind: "CLIENT",
        authorName: "ada",
        createdAt: "2026-01-01T01:00:00.000Z",
      },
      {
        authorKind: "SHARER",
        authorUserId: "owner-1",
        authorName: "Sam Owner",
        createdAt: "2026-01-01T02:00:00.000Z",
      },
      {
        authorKind: "SHARER",
        authorUserId: "sharer-2",
        authorName: "Pat",
        imageSrc: "https://example.com/pat.png",
        createdAt: "2026-01-01T03:00:00.000Z",
      },
    ]);
    expect(people[0]).toMatchObject({
      name: "Sam Owner",
      kindWord: "Owner",
      isOwner: true,
      lastCommentAt: "2026-01-01T02:00:00.000Z",
    });
    expect(people.map((person) => person.name)).toEqual(["Sam Owner", "Ada", "Pat"]);
    expect(people[1]).toMatchObject({
      kindWord: "Client",
      lastCommentAt: "2026-01-01T01:00:00.000Z",
    });
    expect(people[2]).toMatchObject({
      kindWord: "Sharer",
      imageSrc: "https://example.com/pat.png",
    });
  });

  it("shows the owner with no comment time when they never commented", () => {
    const people = derivePeople({ name: "Sam" }, []);
    expect(people).toHaveLength(1);
    expect(people[0]?.lastCommentAt).toBeUndefined();
  });
});

describe("relative time words", () => {
  const now = new Date("2026-01-02T12:00:00.000Z").getTime();
  it("covers each unit from the reader clock", () => {
    expect(relativeTimeWords("2026-01-02T11:59:40.000Z", now)).toBe("just now");
    expect(relativeTimeWords("2026-01-02T11:55:00.000Z", now)).toBe("5 minutes ago");
    expect(relativeTimeWords("2026-01-02T10:00:00.000Z", now)).toBe("2 hours ago");
    expect(relativeTimeWords("2025-12-30T12:00:00.000Z", now)).toBe("3 days ago");
    expect(relativeTimeWords("2025-11-02T12:00:00.000Z", now)).toBe("2 months ago");
    expect(relativeTimeWords("2027-01-02T12:00:00.000Z", now)).toBe("just now");
  });
});

describe("pin overlap offsets", () => {
  it("separates stacked pins deterministically while staying inside the surface", () => {
    const pins = [
      { id: "a", x: 0.5, y: 0.5 },
      { id: "b", x: 0.5, y: 0.5 },
      { id: "c", x: 0.5, y: 0.5 },
    ];
    const first = offsetPins(pins, 800, 600);
    const second = offsetPins(pins, 800, 600);
    expect(first).toEqual(second);
    const positions = pins.map((pin) => ({
      x: pin.x * 800 + first[pin.id]!.dx,
      y: pin.y * 600 + first[pin.id]!.dy,
    }));
    for (const position of positions) {
      expect(position.x).toBeGreaterThanOrEqual(22);
      expect(position.x).toBeLessThanOrEqual(800 - 22);
      expect(position.y).toBeGreaterThanOrEqual(22);
      expect(position.y).toBeLessThanOrEqual(600 - 22);
    }
    for (let i = 0; i < positions.length; i += 1) {
      for (let j = i + 1; j < positions.length; j += 1) {
        const distance = Math.hypot(
          positions[i]!.x - positions[j]!.x,
          positions[i]!.y - positions[j]!.y,
        );
        expect(distance).toBeGreaterThanOrEqual(48);
      }
    }
    expect(first.a).toEqual({ dx: 0, dy: 0 });
  });

  it("clamps edge pins inside and returns zero offsets without a measured surface", () => {
    const offsets = offsetPins([{ id: "edge", x: 0, y: 1 }], 800, 600);
    expect(800 * 0 + offsets.edge!.dx).toBe(22);
    expect(600 * 1 + offsets.edge!.dy).toBe(600 - 22);
    expect(offsetPins([{ id: "x", x: 0.5, y: 0.5 }], 0, 0)).toEqual({ x: { dx: 0, dy: 0 } });
  });
});
