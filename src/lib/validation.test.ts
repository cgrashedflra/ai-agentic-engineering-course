import { describe, expect, it } from "vitest";
import {
  confirmImageLinkSchema,
  createWebLinkSchema,
  fieldErrorsFromZod,
  linkCursorSchema,
  normalizedEmailSchema,
  passwordSchema,
  uploadUrlSchema,
} from "./validation";

const uuid = "123e4567-e89b-12d3-a456-426614174000";

describe("normalizedEmailSchema", () => {
  it("trims and lowers case", () => {
    expect(normalizedEmailSchema.parse("  Jane@Example.COM ")).toBe("jane@example.com");
  });

  it("rejects invalid emails", () => {
    expect(normalizedEmailSchema.safeParse("not-an-email").success).toBe(false);
  });
});

describe("passwordSchema", () => {
  it("enforces 8 to 128 characters on the server side", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(128)).success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(129)).success).toBe(false);
  });
});

describe("createWebLinkSchema", () => {
  it("rejects titles over 120 characters even when browser checks are bypassed", () => {
    const result = createWebLinkSchema.safeParse({
      title: "t".repeat(121),
      targetUrl: "example.com/page",
      clientRequestId: uuid,
    });
    expect(result.success).toBe(false);
  });

  it("rejects bad addresses and bad attempt ids", () => {
    expect(
      createWebLinkSchema.safeParse({
        targetUrl: "ftp://example.com",
        clientRequestId: uuid,
      }).success,
    ).toBe(false);
    expect(
      createWebLinkSchema.safeParse({
        targetUrl: "example.com",
        clientRequestId: "not-a-uuid",
      }).success,
    ).toBe(false);
  });

  it("accepts a clean web link", () => {
    expect(
      createWebLinkSchema.safeParse({
        title: "Example",
        targetUrl: "https://example.com/page",
        clientRequestId: uuid,
      }).success,
    ).toBe(true);
  });

  // covers: AC-7
  it("accepts a title at exactly 120 characters and trims surrounding spaces", () => {
    const result = createWebLinkSchema.safeParse({
      title: `  ${"t".repeat(120)}  `,
      targetUrl: "example.com/page",
      clientRequestId: uuid,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toHaveLength(120);
    }
  });

  // covers: AC-7, AC-11
  it("rejects empty addresses, addresses with spaces, and addresses carrying credentials", () => {
    for (const targetUrl of ["", "   ", "exa mple.com/page", "https://user:pass@example.com/"]) {
      expect(
        createWebLinkSchema.safeParse({ targetUrl, clientRequestId: uuid }).success,
        targetUrl,
      ).toBe(false);
    }
  });

  // covers: AC-7
  it("drops any owner value a caller tries to supply", () => {
    const result = createWebLinkSchema.parse({
      targetUrl: "example.com/page",
      clientRequestId: uuid,
      ownerId: "someone-else",
    });
    expect(result).not.toHaveProperty("ownerId");
  });
});

describe("confirmImageLinkSchema", () => {
  // covers: AC-8
  it("accepts a staging key with an optional title and file name", () => {
    const result = confirmImageLinkSchema.safeParse({
      stagingKey: "staging/user-1/abc.png",
      clientRequestId: uuid,
      title: "Front page",
      fileName: "front.png",
    });
    expect(result.success).toBe(true);
  });

  // covers: AC-8, AC-11
  it("rejects an empty staging key, a bad attempt id, and a title over 120 characters", () => {
    expect(
      confirmImageLinkSchema.safeParse({ stagingKey: "  ", clientRequestId: uuid }).success,
    ).toBe(false);
    expect(
      confirmImageLinkSchema.safeParse({ stagingKey: "staging/a/b.png", clientRequestId: "nope" })
        .success,
    ).toBe(false);
    expect(
      confirmImageLinkSchema.safeParse({
        stagingKey: "staging/a/b.png",
        clientRequestId: uuid,
        title: "t".repeat(121),
      }).success,
    ).toBe(false);
  });
});

describe("linkCursorSchema", () => {
  // covers: AC-9
  it("accepts a cursor with a date and a row id and rejects missing parts", () => {
    expect(
      linkCursorSchema.safeParse({ createdAt: "2026-12-26T00:00:00.000Z", id: "row-1" }).success,
    ).toBe(true);
    expect(linkCursorSchema.safeParse({ createdAt: "", id: "row-1" }).success).toBe(false);
    expect(linkCursorSchema.safeParse({ createdAt: "2026-12-26T00:00:00.000Z" }).success).toBe(
      false,
    );
  });
});

describe("fieldErrorsFromZod", () => {
  // covers: AC-7, AC-12
  it("keeps the first message per field and uses form for pathless issues", () => {
    const parsed = createWebLinkSchema.safeParse({
      title: "t".repeat(121),
      targetUrl: "ftp://example.com",
      clientRequestId: "not-a-uuid",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const fields = fieldErrorsFromZod(parsed.error);
      expect(Object.keys(fields).sort()).toEqual(["clientRequestId", "targetUrl", "title"]);
      expect(fields.title).toBeTruthy();
      expect(fields.targetUrl).toBeTruthy();
    }
  });
});

describe("uploadUrlSchema", () => {
  // covers: AC-8
  it("accepts each allowed type at the size limit", () => {
    for (const contentType of ["image/png", "image/jpeg", "image/webp"] as const) {
      expect(
        uploadUrlSchema.safeParse({
          fileName: "photo",
          contentType,
          sizeBytes: 10485760,
          clientRequestId: uuid,
        }).success,
        contentType,
      ).toBe(true);
    }
  });

  // covers: AC-8
  it("rejects zero, fractional, and negative sizes plus an empty file name and a bad attempt id", () => {
    for (const sizeBytes of [0, -1, 1.5]) {
      expect(
        uploadUrlSchema.safeParse({
          fileName: "photo.png",
          contentType: "image/png",
          sizeBytes,
          clientRequestId: uuid,
        }).success,
        String(sizeBytes),
      ).toBe(false);
    }
    expect(
      uploadUrlSchema.safeParse({
        fileName: "  ",
        contentType: "image/png",
        sizeBytes: 10,
        clientRequestId: uuid,
      }).success,
    ).toBe(false);
    expect(
      uploadUrlSchema.safeParse({
        fileName: "photo.png",
        contentType: "image/png",
        sizeBytes: 10,
        clientRequestId: "not-a-uuid",
      }).success,
    ).toBe(false);
  });

  it("rejects oversize files and wrong types", () => {
    expect(
      uploadUrlSchema.safeParse({
        fileName: "big.png",
        contentType: "image/png",
        sizeBytes: 10485761,
        clientRequestId: uuid,
      }).success,
    ).toBe(false);
    expect(
      uploadUrlSchema.safeParse({
        fileName: "anim.gif",
        contentType: "image/gif",
        sizeBytes: 100,
        clientRequestId: uuid,
      }).success,
    ).toBe(false);
  });
});
