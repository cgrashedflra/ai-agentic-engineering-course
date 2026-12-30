import { describe, expect, it } from "vitest";
import {
  buildPublicUrl,
  createPublicToken,
  decryptPublicToken,
  encryptPublicToken,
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

  // covers: AC-13
  it("round-trips a token through AES-GCM ciphertext that never contains the plain token", () => {
    const secret = "test-encryption-secret";
    const { token } = createPublicToken();
    const ciphertext = encryptPublicToken(token, secret);
    expect(ciphertext).toBeTruthy();
    expect(ciphertext).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(ciphertext).not.toContain(token);
    expect(decryptPublicToken(ciphertext!, secret)).toBe(token);
    expect(hashPublicToken(decryptPublicToken(ciphertext!, secret)!)).toBe(hashPublicToken(token));
  });

  // covers: AC-13
  it("makes a fresh ciphertext each time and rejects wrong secrets and tampered values", () => {
    const secret = "test-encryption-secret";
    const { token } = createPublicToken();
    const first = encryptPublicToken(token, secret)!;
    const second = encryptPublicToken(token, secret)!;
    expect(first).not.toBe(second);
    expect(decryptPublicToken(first, "another-secret")).toBeUndefined();
    const parts = first.split(".");
    parts[3] = `${parts[3]!.startsWith("A") ? "B" : "A"}${parts[3]!.slice(1)}`;
    expect(decryptPublicToken(parts.join("."), secret)).toBeUndefined();
    expect(decryptPublicToken("not-a-ciphertext", secret)).toBeUndefined();
    expect(decryptPublicToken(first, undefined)).toBeUndefined();
  });

  // covers: AC-13
  it("stores nothing when no secret is configured", () => {
    const { token } = createPublicToken();
    expect(encryptPublicToken(token, undefined)).toBeUndefined();
    expect(encryptPublicToken(token, "")).toBeUndefined();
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
