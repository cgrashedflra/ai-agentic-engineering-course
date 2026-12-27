import { createHash, randomBytes } from "node:crypto";

export function hashPublicToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function createPublicToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashPublicToken(token) };
}

export function publicLinkOrigin(baseUrl: string | undefined): string {
  const trimmed = (baseUrl ?? "").trim().replace(/\/+$/, "");
  if (trimmed) {
    try {
      return new URL(trimmed).origin;
    } catch {
      return "http://localhost:3000";
    }
  }
  return "http://localhost:3000";
}

export function buildPublicUrl(token: string, baseUrl: string | undefined): string {
  return `${publicLinkOrigin(baseUrl)}/r/${token}`;
}
