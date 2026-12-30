import { lookup as dnsLookup } from "node:dns";
import { request as httpRequest } from "node:http";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";

export type HeaderBag =
  { get: (name: string) => string | null } | Record<string, string | string[] | undefined>;

export type HopResult = {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  location: string | null;
};

export type ResolveHost = (hostname: string) => Promise<string[]>;

export type FramingCheckDeps = {
  appOrigin: string;
  resolveHost?: ResolveHost;
  fetchOnce?: (url: string) => Promise<HopResult>;
  requestImpl?: (
    url: string,
    options: Record<string, unknown>,
    callback: (res: HopResponseLike) => void,
  ) => HopRequestLike;
  timeoutMs?: number;
  maxRedirects?: number;
};

export type HopResponseLike = {
  statusCode?: number;
  headers: Record<string, string | string[] | undefined>;
  resume?: () => void;
  destroy?: () => void;
};

export type HopRequestLike = {
  on: (event: string, listener: (error: Error) => void) => void;
  destroy: (error?: Error) => void;
  end?: () => void;
};

export type FramingReasonCode =
  | "FRAMING_REFUSED"
  | "HTTP_ERROR"
  | "TIMED_OUT"
  | "UNREACHABLE"
  | "BLOCKED_ADDRESS"
  | "TOO_MANY_REDIRECTS";

export type FramingCheckOutcome = {
  usable: boolean;
  arrived: boolean;
  reasonCode: FramingReasonCode | null;
};

export function framingReasonSentence(code: FramingReasonCode): string {
  switch (code) {
    case "FRAMING_REFUSED":
      return "This site refuses to be shown in a frame on another site.";
    case "HTTP_ERROR":
      return "This site returned an error page instead of the page you asked for.";
    case "TIMED_OUT":
      return "This site took too long to answer.";
    case "UNREACHABLE":
      return "We could not reach this site.";
    case "BLOCKED_ADDRESS":
      return "This address cannot be checked from our server.";
    case "TOO_MANY_REDIRECTS":
      return "This site kept sending us to other addresses.";
  }
}

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_REDIRECTS = 5;

function headerValues(headers: HeaderBag, name: string): string[] {
  if (typeof (headers as { get?: unknown }).get === "function") {
    const value = (headers as { get: (name: string) => string | null }).get(name);
    return value === null ? [] : [value];
  }
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted && value !== undefined) {
      return Array.isArray(value) ? value : [value];
    }
  }
  return [];
}

function firstHeader(headers: HeaderBag, name: string): string | null {
  const values = headerValues(headers, name);
  return values[0] ?? null;
}

function originOf(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed;
  }
}

function sourceMatchesAppOrigin(token: string, appOrigin: string, targetOrigin: string): boolean {
  if (token === "*") {
    return true;
  }
  if (token === "'self'") {
    return targetOrigin === appOrigin;
  }
  try {
    return new URL(token).origin === appOrigin;
  } catch {
    return false;
  }
}

export function framingAllowedFromHeaders(
  headers: HeaderBag,
  appOriginInput: string,
  targetOriginInput: string,
): boolean {
  const appOrigin = originOf(appOriginInput);
  const targetOrigin = originOf(targetOriginInput);
  const policies = headerValues(headers, "content-security-policy");
  const ancestorsDirectives: string[][] = [];
  for (const policy of policies) {
    for (const directive of policy.split(";")) {
      const tokens = directive.trim().split(/\s+/).filter(Boolean);
      if (tokens[0]?.toLowerCase() === "frame-ancestors") {
        ancestorsDirectives.push(tokens.slice(1));
      }
    }
  }
  if (ancestorsDirectives.length > 0) {
    return ancestorsDirectives.every((sources) =>
      sources.some((token) => sourceMatchesAppOrigin(token, appOrigin, targetOrigin)),
    );
  }
  const frameOptions = firstHeader(headers, "x-frame-options");
  if (!frameOptions) {
    return true;
  }
  const words = frameOptions
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter(Boolean);
  if (words.includes("DENY")) {
    return false;
  }
  if (words.includes("SAMEORIGIN")) {
    return targetOrigin === appOrigin;
  }
  return true;
}

function expandIpv6(address: string): number[] | null {
  const lower = address.toLowerCase();
  const halves = lower.split("::");
  if (halves.length > 2) {
    return null;
  }
  const parseSide = (side: string): number[] | null => {
    if (!side) {
      return [];
    }
    const groups: number[] = [];
    for (const part of side.split(":")) {
      if (part.includes(".")) {
        if (!isPublicAddressV4Groups(part)) {
          return null;
        }
        groups.push(...ipv4ToGroups(part));
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(part)) {
          return null;
        }
        groups.push(Number.parseInt(part, 16));
      }
    }
    return groups;
  };
  const left = parseSide(halves[0] ?? "");
  if (left === null) {
    return null;
  }
  if (halves.length === 1) {
    return left.length === 8 ? left : null;
  }
  const right = parseSide(halves[1] ?? "");
  if (right === null) {
    return null;
  }
  const missing = 8 - left.length - right.length;
  if (missing < 1) {
    return null;
  }
  return [...left, ...Array.from({ length: missing }, () => 0), ...right];
}

function ipv4ToGroups(address: string): [number, number] {
  const parts = address.split(".").map((part) => Number.parseInt(part, 10));
  return [((parts[0] ?? 0) << 8) | (parts[1] ?? 0), ((parts[2] ?? 0) << 8) | (parts[3] ?? 0)];
}

function isPublicAddressV4Groups(address: string): boolean {
  const parts = address.split(".");
  if (parts.length !== 4) {
    return false;
  }
  const nums = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number.parseInt(part, 10) : NaN));
  if (nums.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = nums as [number, number, number, number];
  if (a === 0) return false;
  if (a === 10) return false;
  if (a === 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0) return false;
  if (a === 198 && b === 51) return false;
  if (a === 203 && b === 0) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a >= 224) return false;
  return true;
}

function ipv4FromGroups(high: number, low: number): string {
  return `${(high >> 8) & 0xff}.${high & 0xff}.${(low >> 8) & 0xff}.${low & 0xff}`;
}

export function isPublicAddress(address: string): boolean {
  const trimmed = address.trim().toLowerCase();
  const version = isIP(trimmed);
  if (version === 4) {
    return isPublicAddressV4Groups(trimmed);
  }
  if (version !== 6) {
    return false;
  }
  const groups = expandIpv6(trimmed);
  if (!groups || groups.length !== 8) {
    return false;
  }
  if (groups.every((g) => g === 0)) {
    return false;
  }
  const isMapped = groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
  if (isMapped) {
    return isPublicAddressV4Groups(ipv4FromGroups(groups[6] ?? 0, groups[7] ?? 0));
  }
  if (groups[0] === 0 && groups.slice(1, 7).every((g) => g === 0) && groups[7] === 1) {
    return false;
  }
  if (
    (groups[0] ?? 0) === 0x0064 &&
    (groups[1] ?? 0) === 0xff9b &&
    groups.slice(2, 6).every((g) => g === 0)
  ) {
    return isPublicAddressV4Groups(ipv4FromGroups(groups[6] ?? 0, groups[7] ?? 0));
  }
  if ((groups[0] ?? 0) === 0x0100 && groups.slice(1, 4).every((g) => g === 0)) {
    return false;
  }
  if ((groups[0] ?? 0) === 0x2001) {
    if ((groups[1] ?? 0) === 0x0000) return false;
    if ((groups[1] ?? 0) === 0x0002) return false;
    if ((groups[1] ?? 0) === 0x0db8) return false;
    if (((groups[1] ?? 0) & 0xfff0) === 0x0010) return false;
  }
  if ((groups[0] ?? 0) === 0x2002) {
    return isPublicAddressV4Groups(ipv4FromGroups(groups[1] ?? 0, groups[2] ?? 0));
  }
  const first = groups[0] ?? 0;
  if ((first & 0xfe00) === 0xfc00) return false;
  if ((first & 0xffc0) === 0xfe80) return false;
  if ((first & 0xff00) === 0xff00) return false;
  if ((first & 0xe000) !== 0x2000) return false;
  return true;
}

export function screenAddresses(addresses: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const address of addresses) {
    const clean = address.trim();
    if (clean && !seen.has(clean) && isPublicAddress(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result;
}

const defaultResolveHost: ResolveHost = (hostname) =>
  new Promise((resolve, reject) => {
    dnsLookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(addresses.map((entry) => entry.address));
    });
  });

type LookupCallback = (
  error: Error | null,
  address: string | Array<{ address: string; family: number }>,
  family?: number,
) => void;

export function createScreenedLookup(resolveHost: ResolveHost) {
  return (
    hostname: string,
    options: { all?: boolean } | ((error: Error | null, address: string, family: number) => void),
    callback?: LookupCallback,
  ) => {
    const cb: LookupCallback = callback ?? (options as unknown as LookupCallback);
    const wantsAll = typeof options === "object" && options !== null && options.all === true;
    void (async () => {
      try {
        const resolved = await resolveHost(hostname);
        const screened = screenAddresses(resolved);
        if (screened.length === 0) {
          const error = new Error("blocked address") as Error & { code?: string };
          error.code = "EBLOCKEDADDRESS";
          cb(error, "");
          return;
        }
        if (wantsAll) {
          cb(
            null,
            screened.map((address) => ({ address, family: isIP(address) })),
          );
          return;
        }
        const first = screened[0] ?? "";
        cb(null, first, isIP(first));
      } catch (error) {
        cb(error instanceof Error ? error : new Error("lookup failed"), "");
      }
    })();
  };
}

class CheckFailedError extends Error {
  code?: string;

  constructor(message: string, code?: string) {
    super(message);
    if (code) {
      this.code = code;
    }
  }
}

function reasonFromCheckError(error: unknown): FramingReasonCode {
  const code = (error as { code?: string } | null)?.code;
  if (code === "EBLOCKEDADDRESS" || code === "blocked_address") {
    return "BLOCKED_ADDRESS";
  }
  if (code === "timeout") {
    return "TIMED_OUT";
  }
  return "UNREACHABLE";
}

export async function fetchHopGuarded(
  urlString: string,
  deps: {
    resolveHost?: ResolveHost;
    requestImpl?: FramingCheckDeps["requestImpl"];
    timeoutMs: number;
  },
): Promise<HopResult> {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    throw new CheckFailedError("bad address");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new CheckFailedError("bad protocol");
  }
  const hostname = url.hostname.toLowerCase();
  if (isIP(hostname) && !isPublicAddress(hostname)) {
    throw new CheckFailedError("blocked address", "blocked_address");
  }
  const requestImpl =
    deps.requestImpl ??
    ((target: string, options: Record<string, unknown>, callback: (res: HopResponseLike) => void) =>
      (url.protocol === "https:" ? httpsRequest : httpRequest)(target, options, callback));
  const lookup = createScreenedLookup(deps.resolveHost ?? defaultResolveHost);
  const options: Record<string, unknown> = {
    protocol: url.protocol,
    hostname: url.hostname,
    port: url.port ? Number.parseInt(url.port, 10) : undefined,
    path: `${url.pathname}${url.search}`,
    method: "GET",
    headers: {
      "user-agent": BROWSER_USER_AGENT,
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "accept-language": "en-US,en;q=0.9",
    },
    lookup,
    servername: isIP(hostname) ? undefined : hostname,
  };
  return await new Promise<HopResult>((resolve, reject) => {
    let settled = false;
    const fail = (error: Error) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(error);
      }
    };
    const timer = setTimeout(
      () => {
        fail(new CheckFailedError("timeout", "timeout"));
        try {
          req.destroy(new CheckFailedError("timeout", "timeout"));
        } catch {
          // The request may already be gone.
        }
      },
      Math.max(1, deps.timeoutMs),
    );
    const req = requestImpl(urlString, options, (res) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      const status = res.statusCode ?? 0;
      const headers = res.headers ?? {};
      const rawLocation = headers.location;
      const location = Array.isArray(rawLocation)
        ? (rawLocation[0] ?? null)
        : (rawLocation ?? null);
      try {
        res.resume?.();
      } catch {
        // Discarding the body is best effort.
      }
      try {
        req.destroy();
      } catch {
        // The request may already be gone.
      }
      resolve({ status, headers, location });
    });
    req.on("error", (error) => fail(error instanceof Error ? error : new Error("request failed")));
    try {
      req.end?.();
    } catch {
      fail(new CheckFailedError("request failed"));
    }
  });
}

export function classifyHopFinal(
  hop: HopResult,
  currentUrl: string,
  appOrigin: string,
): FramingCheckOutcome {
  let targetOrigin = "";
  try {
    targetOrigin = new URL(currentUrl).origin;
  } catch {
    targetOrigin = "";
  }
  if (hop.status >= 400) {
    return { arrived: true, usable: false, reasonCode: "HTTP_ERROR" };
  }
  if (!framingAllowedFromHeaders(hop.headers, appOrigin, targetOrigin)) {
    return { arrived: true, usable: false, reasonCode: "FRAMING_REFUSED" };
  }
  return { arrived: true, usable: true, reasonCode: null };
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function runFramingCheck(
  targetUrl: string,
  deps: FramingCheckDeps,
): Promise<FramingCheckOutcome> {
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRedirects = deps.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const deadline = Date.now() + timeoutMs;
  let current = targetUrl;
  let redirects = 0;
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return { usable: false, arrived: false, reasonCode: "TIMED_OUT" };
    }
    let hop: HopResult;
    try {
      hop = deps.fetchOnce
        ? await deps.fetchOnce(current)
        : await fetchHopGuarded(current, {
            resolveHost: deps.resolveHost,
            requestImpl: deps.requestImpl,
            timeoutMs: remaining,
          });
    } catch (error) {
      return { usable: false, arrived: false, reasonCode: reasonFromCheckError(error) };
    }
    if (REDIRECT_STATUSES.has(hop.status) && hop.location) {
      if (redirects >= maxRedirects) {
        return { usable: false, arrived: false, reasonCode: "TOO_MANY_REDIRECTS" };
      }
      redirects += 1;
      let next: URL;
      try {
        next = new URL(hop.location, current);
      } catch {
        return { usable: false, arrived: false, reasonCode: "UNREACHABLE" };
      }
      if (next.protocol !== "http:" && next.protocol !== "https:") {
        return { usable: false, arrived: false, reasonCode: "UNREACHABLE" };
      }
      current = next.href;
      continue;
    }
    return classifyHopFinal(hop, current, deps.appOrigin);
  }
}
