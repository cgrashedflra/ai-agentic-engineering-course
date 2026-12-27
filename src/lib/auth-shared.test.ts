import { describe, expect, it } from "vitest";
import {
  computeTrustedOrigins,
  deriveSharerName,
  normalizeEmail,
  validateReturnTarget,
} from "./auth-shared";

describe("normalizeEmail", () => {
  it("trims and lowers case", () => {
    expect(normalizeEmail("  Jane.Doe@Example.COM ")).toBe("jane.doe@example.com");
  });
});

describe("deriveSharerName", () => {
  it("derives a display name from the local part", () => {
    expect(deriveSharerName("jane.doe@example.com")).toBe("Jane Doe");
  });

  it("falls back to Sharer when nothing usable remains", () => {
    expect(deriveSharerName("...@example.com")).toBe("Sharer");
    expect(deriveSharerName("")).toBe("Sharer");
  });

  it("caps the derived name", () => {
    expect(deriveSharerName(`${"a".repeat(80)}@example.com`).length).toBeLessThanOrEqual(50);
  });

  // covers: AC-1
  it("turns underscores and plus signs into word breaks", () => {
    expect(deriveSharerName("jane_doe+news@example.com")).toBe("Jane Doe News");
  });

  // covers: AC-1
  it("keeps digits while capitalising each word", () => {
    expect(deriveSharerName("sharer123@example.com")).toBe("Sharer123");
  });

  // covers: AC-1
  it("uses the whole text when there is no at sign", () => {
    expect(deriveSharerName("jane doe")).toBe("Jane Doe");
  });
});

describe("validateReturnTarget", () => {
  it("honors /links paths", () => {
    expect(validateReturnTarget("/links")).toBe("/links");
    expect(validateReturnTarget("/links/new")).toBe("/links/new");
  });

  it("drops fragments", () => {
    expect(validateReturnTarget("/links/new#top")).toBe("/links/new");
  });

  it("rejects schemes, hosts, and backslashes", () => {
    expect(validateReturnTarget("https://evil.example/links")).toBe("/links");
    expect(validateReturnTarget("//evil.example/links")).toBe("/links");
    expect(validateReturnTarget("/links\\new")).toBe("/links");
    expect(validateReturnTarget("javascript:alert(1)")).toBe("/links");
  });

  it("rejects whitespace and other paths", () => {
    expect(validateReturnTarget("/links/new page")).toBe("/links");
    expect(validateReturnTarget("/sign-up")).toBe("/links");
    expect(validateReturnTarget(null)).toBe("/links");
    expect(validateReturnTarget(undefined)).toBe("/links");
  });

  it("decodes once before checking", () => {
    expect(validateReturnTarget("%2flinks%2fnew")).toBe("/links/new");
    expect(validateReturnTarget("%2f%2fevil.example")).toBe("/links");
  });

  // covers: AC-6
  it("rejects lookalike paths that are not under links", () => {
    expect(validateReturnTarget("/linksXYZ")).toBe("/links");
    expect(validateReturnTarget("/link")).toBe("/links");
    expect(validateReturnTarget("")).toBe("/links");
  });

  // covers: AC-6
  it("keeps a query string on an allowed path", () => {
    expect(validateReturnTarget("/links/new?mode=image")).toBe("/links/new?mode=image");
    expect(validateReturnTarget("/links/")).toBe("/links/");
  });

  // covers: AC-6
  it("falls back when decoding fails or control characters hide in the text", () => {
    expect(validateReturnTarget("%E0%A4%A")).toBe("/links");
    expect(validateReturnTarget("%09/links/new")).toBe("/links");
    expect(validateReturnTarget("HTTPS://evil.example/links")).toBe("/links");
  });
});

describe("computeTrustedOrigins", () => {
  it("builds exact origins only", () => {
    const origins = computeTrustedOrigins({
      baseUrl: "https://app.example.com/",
      nodeEnv: "production",
      vercelUrl: "preview-abc.vercel.app",
      extraOrigins: "https://alias.example.com, *, https://*.evil.example.com",
    });
    expect(origins).toEqual([
      "https://app.example.com",
      "https://preview-abc.vercel.app",
      "https://alias.example.com",
    ]);
  });

  it("adds localhost only outside production", () => {
    expect(computeTrustedOrigins({ nodeEnv: "development" })).toContain("http://localhost:3000");
    expect(computeTrustedOrigins({ nodeEnv: "production" })).not.toContain("http://localhost:3000");
  });

  // covers: AC-11
  it("never repeats an origin and drops values that are not origins", () => {
    const origins = computeTrustedOrigins({
      baseUrl: "https://app.example.com/",
      nodeEnv: "production",
      extraOrigins: "https://app.example.com, not a url, ftp://files.example.com, ,",
    });
    expect(origins).toEqual(["https://app.example.com"]);
  });

  // covers: AC-11
  it("requires a scheme on the app and extra origins", () => {
    expect(computeTrustedOrigins({ baseUrl: "app.example.com", nodeEnv: "production" })).toEqual(
      [],
    );
    expect(
      computeTrustedOrigins({
        nodeEnv: "production",
        extraOrigins: "alias.example.com",
      }),
    ).toEqual([]);
  });

  // covers: AC-11
  it("reads a bare deployment host with or without a scheme and rejects wildcards there too", () => {
    expect(
      computeTrustedOrigins({
        nodeEnv: "production",
        vercelUrl: "https://preview-abc.vercel.app",
      }),
    ).toEqual(["https://preview-abc.vercel.app"]);
    expect(computeTrustedOrigins({ nodeEnv: "production", vercelUrl: "*.vercel.app" })).toEqual([]);
  });
});
