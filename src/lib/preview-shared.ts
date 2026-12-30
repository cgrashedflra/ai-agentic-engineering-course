export type PreviewMode = "image" | "checking" | "embed" | "cannotShow";

export type ShareLinkResult =
  | { kind: "ready"; publicUrl: string }
  | { kind: "rotated"; publicUrl: string }
  | { kind: "notFound" };

export type PreviewProjectFacts = {
  hasImage: boolean;
  framingAllowed?: boolean | null;
};

export function derivePreviewMode(facts: PreviewProjectFacts): PreviewMode {
  if (facts.hasImage) {
    return "image";
  }
  if (facts.framingAllowed === null || facts.framingAllowed === undefined) {
    return "checking";
  }
  if (facts.framingAllowed) {
    return "embed";
  }
  return "cannotShow";
}

export type PreviewCommentInput = {
  id: string;
  parentId?: string | null;
  authorKind: "SHARER" | "CLIENT";
  authorName: string;
  body: string;
  pinX?: number | null;
  pinY?: number | null;
  status: "OPEN" | "RESOLVED";
  createdAt: string;
  imageSrc?: string | null;
};

export type PreviewReply = PreviewCommentInput;
export type PreviewThread = PreviewCommentInput & { replies: PreviewReply[] };

export function buildThreads(comments: readonly PreviewCommentInput[]): PreviewThread[] {
  const repliesByParent = new Map<string, PreviewReply[]>();
  for (const comment of comments) {
    if (comment.parentId) {
      const list = repliesByParent.get(comment.parentId) ?? [];
      list.push(comment);
      repliesByParent.set(comment.parentId, list);
    }
  }
  return comments
    .filter((comment) => !comment.parentId)
    .map((root) => ({ ...root, replies: repliesByParent.get(root.id) ?? [] }));
}

export function authorKindWord(kind: "SHARER" | "CLIENT"): string {
  return kind === "SHARER" ? "Sharer" : "Client";
}

export function pinStatusWord(status: "OPEN" | "RESOLVED"): string {
  return status === "RESOLVED" ? "Resolved" : "Open";
}

export function pinAccessibleName(input: {
  authorKind: "SHARER" | "CLIENT";
  authorName: string;
  replyCount: number;
  status: "OPEN" | "RESOLVED";
}): string {
  const replies = input.replyCount === 1 ? "1 reply" : `${input.replyCount} replies`;
  return `${authorKindWord(input.authorKind)} ${input.authorName}, ${replies}, ${pinStatusWord(input.status)}`;
}

export type PersonAuthorInput = {
  authorKind: "SHARER" | "CLIENT";
  authorUserId?: string | null;
  authorName: string;
  imageSrc?: string | null;
  createdAt: string;
};

export type PersonRow = {
  key: string;
  name: string;
  kindWord: string;
  imageSrc?: string;
  isOwner: boolean;
  lastCommentAt?: string;
};

function personKey(author: PersonAuthorInput): string {
  if (author.authorKind === "SHARER" && author.authorUserId) {
    return `user:${author.authorUserId}`;
  }
  return `${author.authorKind}:${author.authorName.trim().toLowerCase()}`;
}

export function derivePeople(
  owner: { userId?: string; name: string; imageSrc?: string | null },
  authors: readonly PersonAuthorInput[],
): PersonRow[] {
  const rows = new Map<string, PersonRow>();
  const ownerKey = owner.userId ? `user:${owner.userId}` : "owner";
  rows.set(ownerKey, {
    key: ownerKey,
    name: owner.name,
    kindWord: "Owner",
    ...(owner.imageSrc ? { imageSrc: owner.imageSrc } : {}),
    isOwner: true,
  });
  for (const author of authors) {
    const key = personKey(author);
    const existing = rows.get(key);
    const name = author.authorName.trim() || "Unknown";
    if (!existing) {
      rows.set(key, {
        key,
        name,
        kindWord: authorKindWord(author.authorKind),
        ...(author.imageSrc ? { imageSrc: author.imageSrc } : {}),
        isOwner: false,
        lastCommentAt: author.createdAt,
      });
      continue;
    }
    if (
      !existing.lastCommentAt ||
      new Date(author.createdAt).getTime() > new Date(existing.lastCommentAt).getTime()
    ) {
      existing.lastCommentAt = author.createdAt;
    }
    if (!existing.imageSrc && author.imageSrc) {
      existing.imageSrc = author.imageSrc;
    }
  }
  return [...rows.values()].map((row, index) => ({ ...row, key: `person-${index}` }));
}

export function relativeTimeWords(iso: string, nowMs: number): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) {
    return "";
  }
  const diff = nowMs - time;
  if (diff < 60_000) {
    return "just now";
  }
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) {
    return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }
  const days = Math.floor(hours / 24);
  if (days < 30) {
    return days === 1 ? "1 day ago" : `${days} days ago`;
  }
  const months = Math.floor(days / 30);
  if (months < 12) {
    return months === 1 ? "1 month ago" : `${months} months ago`;
  }
  const years = Math.floor(months / 12);
  return years === 1 ? "1 year ago" : `${years} years ago`;
}

export type PinSpot = {
  id: string;
  x: number;
  y: number;
};

const PIN_MIN_SEPARATION_PX = 48;
const PIN_EDGE_PX = 22;
const OFFSET_CANDIDATES: Array<[number, number]> = [
  [0, 0],
  [48, 0],
  [-48, 0],
  [0, -48],
  [0, 48],
  [40, -28],
  [-40, -28],
  [40, 28],
  [-40, 28],
  [72, 0],
  [-72, 0],
  [0, -72],
  [0, 72],
  [64, -48],
  [-64, -48],
  [64, 48],
  [-64, 48],
  [96, 0],
  [-96, 0],
  [0, -96],
  [0, 96],
  [88, -64],
  [-88, -64],
  [88, 64],
  [-88, 64],
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function offsetPins(
  pins: readonly PinSpot[],
  widthPx: number,
  heightPx: number,
): Record<string, { dx: number; dy: number }> {
  const result: Record<string, { dx: number; dy: number }> = {};
  if (!(widthPx > 0) || !(heightPx > 0)) {
    for (const pin of pins) {
      result[pin.id] = { dx: 0, dy: 0 };
    }
    return result;
  }
  const placed: Array<{ x: number; y: number }> = [];
  for (const pin of pins) {
    const baseX = pin.x * widthPx;
    const baseY = pin.y * heightPx;
    let chosen = {
      x: clamp(baseX, PIN_EDGE_PX, widthPx - PIN_EDGE_PX),
      y: clamp(baseY, PIN_EDGE_PX, heightPx - PIN_EDGE_PX),
    };
    for (const [dx, dy] of OFFSET_CANDIDATES) {
      const candidate = {
        x: clamp(baseX + dx, PIN_EDGE_PX, widthPx - PIN_EDGE_PX),
        y: clamp(baseY + dy, PIN_EDGE_PX, heightPx - PIN_EDGE_PX),
      };
      const clear = placed.every(
        (other) =>
          Math.hypot(candidate.x - other.x, candidate.y - other.y) >= PIN_MIN_SEPARATION_PX,
      );
      if (clear) {
        chosen = candidate;
        break;
      }
    }
    placed.push(chosen);
    result[pin.id] = { dx: chosen.x - baseX, dy: chosen.y - baseY };
  }
  return result;
}
