import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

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

// Server-only key material for token ciphertext. A dedicated TOKEN_ENCRYPTION_KEY wins;
// otherwise the auth secret serves, so recovery keeps working without a new required value.
export function publicTokenEncryptionSecret(): string | undefined {
  const dedicated = process.env.TOKEN_ENCRYPTION_KEY?.trim();
  if (dedicated) {
    return dedicated;
  }
  const authSecret = process.env.BETTER_AUTH_SECRET?.trim();
  return authSecret || undefined;
}

function tokenEncryptionKey(secret: string): Buffer {
  return createHash("sha256").update(secret, "utf8").digest();
}

// AES-256-GCM ciphertext as v1.<iv>.<tag>.<ciphertext>, every part base64url text.
// Returns undefined when no secret is configured, so callers store hash only.
export function encryptPublicToken(token: string, secret: string | undefined): string | undefined {
  if (!secret) {
    return undefined;
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", tokenEncryptionKey(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

// Exact inverse of encryptPublicToken. Any malformed value, wrong secret, or tampered tag gives undefined.
export function decryptPublicToken(
  ciphertext: string,
  secret: string | undefined,
): string | undefined {
  if (!secret) {
    return undefined;
  }
  try {
    const parts = ciphertext.split(".");
    if (parts.length !== 4 || parts[0] !== "v1") {
      return undefined;
    }
    const [, ivText, tagText, bodyText] = parts;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      tokenEncryptionKey(secret),
      Buffer.from(ivText!, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagText!, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(bodyText!, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return undefined;
  }
}
