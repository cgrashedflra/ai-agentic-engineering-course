export const SESSION_EXPIRES_IN_SECONDS = 75 * 24 * 60 * 60;
export const SESSION_UPDATE_AGE_SECONDS = 24 * 60 * 60;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function deriveSharerName(email: string): string {
  const normalized = normalizeEmail(email);
  const localPart = normalized.includes("@") ? normalized.split("@")[0] : normalized;
  const cleaned = (localPart ?? "")
    .replace(/[._+\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 50)
    .trim();
  if (!cleaned || !/[a-z0-9]/i.test(cleaned)) {
    return "Sharer";
  }
  return cleaned
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function validateReturnTarget(value: string | null | undefined): string {
  const fallback = "/projects";
  if (!value) {
    return fallback;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  if (/[\u0000-\u0020\u007f]/.test(decoded)) {
    return fallback;
  }
  if (decoded.includes("\\")) {
    return fallback;
  }
  const withoutFragment = decoded.split("#")[0] ?? "";
  if (
    withoutFragment.startsWith("//") ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(withoutFragment) ||
    withoutFragment.includes("://")
  ) {
    return fallback;
  }
  const pathPart = withoutFragment.split("?")[0] ?? "";
  if (pathPart === "/projects" || pathPart.startsWith("/projects/")) {
    return withoutFragment;
  }
  return fallback;
}

function toExactOrigin(value: string, allowBareHost: boolean): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes("*")) {
    return null;
  }
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
    ? trimmed
    : allowBareHost
      ? `https://${trimmed}`
      : trimmed;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export type TrustedOriginsInput = {
  baseUrl?: string | null;
  nodeEnv?: string | null;
  vercelUrl?: string | null;
  extraOrigins?: string | null;
};

export function computeTrustedOrigins(input: TrustedOriginsInput): string[] {
  const origins: string[] = [];
  const add = (origin: string | null) => {
    if (origin && !origins.includes(origin)) {
      origins.push(origin);
    }
  };

  if (input.baseUrl) {
    add(toExactOrigin(input.baseUrl, false));
  }
  const nodeEnv = input.nodeEnv ?? process.env.NODE_ENV;
  if (nodeEnv !== "production") {
    add("http://localhost:3000");
  }
  if (input.vercelUrl) {
    add(toExactOrigin(input.vercelUrl.replace(/^https?:\/\//i, ""), true));
  }
  const extras = (input.extraOrigins ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  for (const extra of extras) {
    add(toExactOrigin(extra, false));
  }
  return origins;
}
