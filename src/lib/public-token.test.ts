import { describe, expect, it } from "vitest";
import {
  buildPublicUrl,
  createPublicToken,
  hashPublicToken,
  publicLinkOrigin,
} from "./public-token";

describe("public tokens", () => {
  it("makes a token whose hash is stored instead of the token", () => {
    const { token, tokenHash } = createPublicToken();
    expect(token).toHaveLength(43);
    expect(tokenHash).toBe(hashPublicToken(token));
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash).not.toBe(token);
  });

  it("makes distinct tokens each time", () => {
    expect(createPublicToken().token).not.toBe(createPublicToken().token);
  });

  it("builds the public link from the app origin", () => {
    expect(buildPublicUrl("abc", "https://app.example.com/")).toBe("https://app.example.com/r/abc");
    expect(buildPublicUrl("abc", undefined)).toBe("http://localhost:3000/r/abc");
  });

  // covers: AC-10
  it("uses only text that is safe to paste into an address", () => {
    for (let attempt = 0; attempt < 25; attempt += 1) {
      expect(createPublicToken().token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });

  // covers: AC-10
  it("hashes with sha256 and hex text so the stored form can never be pasted as a link", () => {
    expect(hashPublicToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  // covers: AC-10
  it("falls back to the local origin for a missing or unreadable app address and drops any path", () => {
    expect(publicLinkOrigin(undefined)).toBe("http://localhost:3000");
    expect(publicLinkOrigin("   ")).toBe("http://localhost:3000");
    expect(publicLinkOrigin("not a url")).toBe("http://localhost:3000");
    expect(publicLinkOrigin("https://app.example.com/some/path///")).toBe(
      "https://app.example.com",
    );
  });
});
