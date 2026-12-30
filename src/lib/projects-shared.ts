export const PENDING_PROJECT_STORAGE_KEY = "reviewit.pendingReviewLink";
export const TITLE_MAX_LENGTH = 120;
export const IMAGE_MAX_BYTES = 10485760;
export const IMAGE_MAX_PIXELS = 50000000;

export const IMAGE_CONTENT_TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
} as const;

export type ImageContentType = keyof typeof IMAGE_CONTENT_TYPES;
export type ImageExtension = (typeof IMAGE_CONTENT_TYPES)[ImageContentType];

export function normalizeWebUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (/\s/.test(trimmed) || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return null;
  }
  if (trimmed.startsWith("//")) {
    return null;
  }

  let candidate: string;
  if (trimmed.includes("://")) {
    const scheme = trimmed.slice(0, trimmed.indexOf("://")).toLowerCase();
    if (scheme !== "http" && scheme !== "https") {
      return null;
    }
    candidate = trimmed;
  } else {
    const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):(.*)$/);
    if (schemeMatch && !/^\d/.test(schemeMatch[2] ?? "")) {
      return null;
    }
    candidate = `https://${trimmed}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return null;
  }
  if (url.username || url.password) {
    return null;
  }
  const hostname = url.hostname.toLowerCase();
  const isIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
  if (hostname !== "localhost" && !hostname.includes(".") && !isIpv4 && !hostname.includes(":")) {
    return null;
  }
  return url.toString();
}

export function defaultWebTitle(normalizedUrl: string): string {
  try {
    const hostname = new URL(normalizedUrl).hostname.toLowerCase().replace(/^www\./, "");
    if (!hostname) {
      return "Untitled project";
    }
    return hostname.slice(0, TITLE_MAX_LENGTH);
  } catch {
    return "Untitled project";
  }
}

export function sanitizeImageFileName(fileName: string, fallbackExtension: ImageExtension): string {
  const base = (fileName.split(/[\\/]/).pop() ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .replace(/^\.+/, "");
  if (!base || base === "." || base === "..") {
    return `image.${fallbackExtension}`;
  }
  return base.slice(0, 255);
}

export function deriveImageTitle(fileName: string): string {
  const clean = sanitizeImageFileName(fileName, "png");
  const stem = clean.replace(/\.[^.]+$/, "").trim();
  if (!stem) {
    return "Untitled image";
  }
  return stem.slice(0, TITLE_MAX_LENGTH);
}

export function imageExtensionForContentType(contentType: string): ImageExtension | null {
  const ext = IMAGE_CONTENT_TYPES[contentType.trim().toLowerCase() as ImageContentType];
  return ext ?? null;
}

export function contentTypeForImageExtension(extension: string): ImageContentType | null {
  const normalized = extension.trim().toLowerCase().replace(/^\./, "");
  for (const [mime, ext] of Object.entries(IMAGE_CONTENT_TYPES) as Array<
    [ImageContentType, ImageExtension]
  >) {
    if (ext === normalized) {
      return mime;
    }
  }
  return null;
}

export function validateClaimedImage(input: {
  contentType: string;
  sizeBytes: number;
}): string | null {
  if (!imageExtensionForContentType(input.contentType)) {
    return "Choose a PNG, JPEG, or WebP image.";
  }
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0) {
    return "Choose an image file first.";
  }
  if (input.sizeBytes > IMAGE_MAX_BYTES) {
    return "That image is too large. Choose a file up to 10 MB.";
  }
  return null;
}

export function sniffImageType(
  bytes: Uint8Array,
): { contentType: ImageContentType; extension: ImageExtension } | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { contentType: "image/png", extension: "png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { contentType: "image/webp", extension: "webp" };
  }
  return null;
}

const stagingKeyPattern = /^staging\/([^/]+)\/([0-9a-fA-F-]{36})\.(png|jpg|webp)$/;

export function parseStagingKey(
  key: string,
): { ownerId: string; objectId: string; extension: ImageExtension } | null {
  const match = key.match(stagingKeyPattern);
  if (!match) {
    return null;
  }
  return {
    ownerId: match[1] ?? "",
    objectId: match[2] ?? "",
    extension: (match[3] ?? "png") as ImageExtension,
  };
}

export type ProjectSideStatus = "notFilled" | "notChecked" | "ready" | "cannotShow";

export function deriveLiveSideStatus(input: {
  hasLink: boolean;
  framingAllowed?: boolean | null;
}): ProjectSideStatus {
  if (!input.hasLink) {
    return "notFilled";
  }
  if (input.framingAllowed === null || input.framingAllowed === undefined) {
    return "notChecked";
  }
  return input.framingAllowed ? "ready" : "cannotShow";
}

export function deriveImageSideStatus(hasImage: boolean): ProjectSideStatus {
  return hasImage ? "ready" : "notFilled";
}

export function projectSideStatusWords(status: ProjectSideStatus): string {
  switch (status) {
    case "notFilled":
      return "Not filled yet";
    case "notChecked":
      return "Not checked yet";
    case "ready":
      return "Ready to publish";
    case "cannotShow":
      return "Cannot show live preview";
  }
}

export function deriveFinalImageKey(stagingKey: string): string | null {
  const parsed = parseStagingKey(stagingKey);
  if (!parsed) {
    return null;
  }
  return `images/${parsed.ownerId}/${parsed.objectId}.${parsed.extension}`;
}
