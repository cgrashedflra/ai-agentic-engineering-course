import { describe, expect, it } from "vitest";
import {
  IMAGE_MAX_BYTES,
  contentTypeForImageExtension,
  deriveFinalImageKey,
  deriveImageTitle,
  defaultWebTitle,
  imageExtensionForContentType,
  normalizeWebUrl,
  parseStagingKey,
  sanitizeImageFileName,
  sniffImageType,
  validateClaimedImage,
} from "./projects-shared";

describe("normalizeWebUrl", () => {
  it("adds https when no scheme is given", () => {
    expect(normalizeWebUrl("example.com/page")).toBe("https://example.com/page");
  });

  it("keeps http and https schemes", () => {
    expect(normalizeWebUrl("http://example.com")).toBe("http://example.com/");
    expect(normalizeWebUrl("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
  });

  it("rejects empty text, spaces, and other schemes", () => {
    expect(normalizeWebUrl("   ")).toBeNull();
    expect(normalizeWebUrl("exa mple.com")).toBeNull();
    expect(normalizeWebUrl("ftp://example.com")).toBeNull();
    expect(normalizeWebUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeWebUrl("//example.com")).toBeNull();
  });

  it("accepts a port without a scheme", () => {
    expect(normalizeWebUrl("localhost:3000/app")).toBe("https://localhost:3000/app");
  });

  // covers: AC-7, AC-11
  it("rejects addresses carrying credentials and single label hosts", () => {
    expect(normalizeWebUrl("https://user:pass@example.com/page")).toBeNull();
    expect(normalizeWebUrl("example")).toBeNull();
    expect(normalizeWebUrl("https://example")).toBeNull();
  });

  // covers: AC-7
  it("rejects mail and data schemes used as a trick", () => {
    expect(normalizeWebUrl("mailto:assistant@example.com")).toBeNull();
    expect(normalizeWebUrl("data:text/html,hello")).toBeNull();
  });

  // covers: AC-7
  it("lowers the scheme and host while keeping the path and query as typed", () => {
    expect(normalizeWebUrl("HTTPS://EXAMPLE.COM/Pricing?plan=pro")).toBe(
      "https://example.com/Pricing?plan=pro",
    );
  });

  // covers: AC-7
  it("accepts a plain internet address with a port and no scheme", () => {
    expect(normalizeWebUrl("127.0.0.1:3000/app")).toBe("https://127.0.0.1:3000/app");
  });
});

describe("defaultWebTitle", () => {
  it("uses the host without www", () => {
    expect(defaultWebTitle("https://www.example.com/page")).toBe("example.com");
  });

  it("shortens to 120 characters", () => {
    const host = `${"a".repeat(140)}.com`;
    expect(defaultWebTitle(`https://${host}/`).length).toBe(120);
  });

  // covers: AC-7
  it("strips one leading www and falls back for text that is not a web address", () => {
    expect(defaultWebTitle("https://www.www.example.com/")).toBe("www.example.com");
    expect(defaultWebTitle("not a web address")).toBe("Untitled project");
  });
});

describe("image file rules", () => {
  it("maps allowed content types", () => {
    expect(imageExtensionForContentType("image/png")).toBe("png");
    expect(imageExtensionForContentType("image/jpeg")).toBe("jpg");
    expect(imageExtensionForContentType("image/webp")).toBe("webp");
    expect(imageExtensionForContentType("image/gif")).toBeNull();
  });

  it("accepts files at the size limit and rejects larger ones", () => {
    expect(
      validateClaimedImage({ contentType: "image/png", sizeBytes: IMAGE_MAX_BYTES }),
    ).toBeNull();
    expect(
      validateClaimedImage({ contentType: "image/png", sizeBytes: IMAGE_MAX_BYTES + 1 }),
    ).not.toBeNull();
    expect(validateClaimedImage({ contentType: "image/gif", sizeBytes: 10 })).not.toBeNull();
    expect(validateClaimedImage({ contentType: "image/png", sizeBytes: 0 })).not.toBeNull();
  });

  it("sanitizes file names and derives titles", () => {
    expect(sanitizeImageFileName("../../My Photo.PNG", "png")).toBe("My Photo.PNG");
    expect(sanitizeImageFileName("..", "png")).toBe("image.png");
    expect(deriveImageTitle("My Photo.PNG")).toBe("My Photo");
    expect(deriveImageTitle("x".repeat(200))).toHaveLength(120);
  });

  // covers: AC-8
  it("strips folder parts from slash and backslash paths on any system", () => {
    expect(sanitizeImageFileName("C:\\Users\\sam\\Desktop shot.jpg", "jpg")).toBe(
      "Desktop shot.jpg",
    );
    expect(sanitizeImageFileName("/tmp/upload/webp shot.webp", "webp")).toBe("webp shot.webp");
  });

  // covers: AC-8
  it("maps file endings back to content types and rejects unknown endings", () => {
    expect(contentTypeForImageExtension("jpg")).toBe("image/jpeg");
    expect(contentTypeForImageExtension(".WEBP")).toBe("image/webp");
    expect(contentTypeForImageExtension("gif")).toBeNull();
  });

  // covers: AC-8
  it("rejects fractional and not a number sizes", () => {
    expect(validateClaimedImage({ contentType: "image/png", sizeBytes: 1.5 })).not.toBeNull();
    expect(
      validateClaimedImage({ contentType: "image/png", sizeBytes: Number.NaN }),
    ).not.toBeNull();
  });
});

describe("sniffImageType", () => {
  it("reads magic bytes", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
    expect(sniffImageType(png)?.extension).toBe("png");
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]);
    expect(sniffImageType(jpeg)?.contentType).toBe("image/jpeg");
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(sniffImageType(webp)?.extension).toBe("webp");
    expect(sniffImageType(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

describe("storage keys", () => {
  const staging = "staging/user-1/123e4567-e89b-12d3-a456-426614174000.png";

  it("parses staging keys", () => {
    expect(parseStagingKey(staging)).toEqual({
      ownerId: "user-1",
      objectId: "123e4567-e89b-12d3-a456-426614174000",
      extension: "png",
    });
    expect(parseStagingKey("images/user-1/x.png")).toBeNull();
  });

  it("derives the final key from the staging key", () => {
    expect(deriveFinalImageKey(staging)).toBe(
      "images/user-1/123e4567-e89b-12d3-a456-426614174000.png",
    );
  });
});
