import { describe, expect, it } from "vitest";
import {
  createScreenedLookup,
  fetchHopGuarded,
  framingAllowedFromHeaders,
  isPublicAddress,
  runFramingCheck,
  screenAddresses,
  type HopRequestLike,
  type HopResponseLike,
} from "./framing-check";

const APP_ORIGIN = "https://app.example.com";
const TARGET_ORIGIN = "https://target.example.com";

describe("framing rulings", () => {
  it("allows framing when no header governs", () => {
    expect(framingAllowedFromHeaders({}, APP_ORIGIN, TARGET_ORIGIN)).toBe(true);
  });

  it("denies on X-Frame-Options DENY and allows SAMEORIGIN only for our own origin", () => {
    expect(
      framingAllowedFromHeaders({ "x-frame-options": "DENY" }, APP_ORIGIN, TARGET_ORIGIN),
    ).toBe(false);
    expect(
      framingAllowedFromHeaders({ "x-frame-options": "SAMEORIGIN" }, APP_ORIGIN, TARGET_ORIGIN),
    ).toBe(false);
    expect(
      framingAllowedFromHeaders({ "x-frame-options": "SAMEORIGIN" }, APP_ORIGIN, APP_ORIGIN),
    ).toBe(true);
  });

  it("lets a policy directive govern over X-Frame-Options", () => {
    expect(
      framingAllowedFromHeaders(
        {
          "x-frame-options": "DENY",
          "content-security-policy": "frame-ancestors https://app.example.com",
        },
        APP_ORIGIN,
        TARGET_ORIGIN,
      ),
    ).toBe(true);
  });

  it("denies when frame-ancestors names another origin or none", () => {
    expect(
      framingAllowedFromHeaders(
        { "content-security-policy": "frame-ancestors https://other.example.com" },
        APP_ORIGIN,
        TARGET_ORIGIN,
      ),
    ).toBe(false);
    expect(
      framingAllowedFromHeaders(
        { "content-security-policy": "frame-ancestors 'none'" },
        APP_ORIGIN,
        TARGET_ORIGIN,
      ),
    ).toBe(false);
    expect(
      framingAllowedFromHeaders(
        { "content-security-policy": "default-src 'self'; frame-ancestors *" },
        APP_ORIGIN,
        TARGET_ORIGIN,
      ),
    ).toBe(true);
  });

  it("reads headers through the Headers shape too", () => {
    const headers = new Headers({ "X-Frame-Options": "DENY" });
    expect(framingAllowedFromHeaders(headers, APP_ORIGIN, TARGET_ORIGIN)).toBe(false);
  });
});

describe("address screening", () => {
  it("blocks private, loopback, link local, multicast, reserved, and unspecified ranges", () => {
    const blocked = [
      "10.0.0.5",
      "172.16.0.9",
      "192.168.1.1",
      "127.0.0.1",
      "169.254.1.1",
      "224.0.0.1",
      "240.0.0.1",
      "0.0.0.0",
      "100.64.0.1",
      "::1",
      "::",
      "fe80::1",
      "fd00::1",
      "ff02::1",
      "2001:db8::1",
      "::ffff:10.0.0.1",
      "not-an-ip",
    ];
    for (const address of blocked) {
      expect(isPublicAddress(address), address).toBe(false);
    }
    expect(isPublicAddress("93.184.216.34")).toBe(true);
    expect(isPublicAddress("2606:2800:220:1:248:1893:25c8:1946")).toBe(true);
    expect(screenAddresses(["10.0.0.1", "93.184.216.34", "93.184.216.34"])).toEqual([
      "93.184.216.34",
    ]);
  });

  it("binds the connection to a screened public address from a changing resolver", async () => {
    let call = 0;
    const changingAnswers: string[][] = [["10.0.0.9", "93.184.216.34"], ["10.0.0.9"]];
    const lookup = createScreenedLookup(async () => changingAnswers[call++] ?? []);
    const first = await new Promise<{ address: string; error: Error | null }>((resolve) => {
      lookup("target.example.com", {}, (error, address) =>
        resolve({ address: String(address), error: error as Error | null }),
      );
    });
    expect(first.error).toBeNull();
    expect(first.address).toBe("93.184.216.34");

    const second = await new Promise<{ address: string; error: Error | null }>((resolve) => {
      lookup("target.example.com", {}, (error, address) =>
        resolve({ address: String(address), error: error as Error | null }),
      );
    });
    expect(second.error).toBeTruthy();
    expect(second.address).not.toBe("10.0.0.9");
  });

  it("never hands a private address to the connection on a guarded hop", async () => {
    const handedToConnection: string[] = [];
    const requestImpl = (
      _url: string,
      options: Record<string, unknown>,
      callback: (res: HopResponseLike) => void,
    ): HopRequestLike => {
      const lookup = options.lookup as (
        host: string,
        opts: Record<string, unknown>,
        cb: (error: Error | null, address: string, family: number) => void,
      ) => void;
      const listeners = new Map<string, Array<(error: Error) => void>>();
      const req: HopRequestLike & { emitError: (e: Error) => void } = {
        on(event, listener) {
          const list = listeners.get(event) ?? [];
          list.push(listener);
          listeners.set(event, list);
        },
        destroy: () => undefined,
        emitError: (error: Error) => {
          for (const listener of listeners.get("error") ?? []) {
            listener(error);
          }
        },
        end: () => {
          lookup("target.example.com", {}, (error, address) => {
            if (error) {
              req.emitError(error);
              return;
            }
            handedToConnection.push(address);
            callback({
              statusCode: 200,
              headers: {},
              resume: () => undefined,
            });
          });
        },
      };
      return req;
    };

    const ok = await fetchHopGuarded("https://target.example.com/page", {
      resolveHost: async () => ["10.0.0.9", "93.184.216.34"],
      requestImpl,
      timeoutMs: 1_000,
    });
    expect(ok.status).toBe(200);
    expect(handedToConnection).toEqual(["93.184.216.34"]);

    await expect(
      fetchHopGuarded("https://target.example.com/page", {
        resolveHost: async () => ["10.0.0.9"],
        requestImpl,
        timeoutMs: 1_000,
      }),
    ).rejects.toThrow();
    expect(handedToConnection).toEqual(["93.184.216.34"]);
  });

  it("refuses an IP literal private target before any connection", async () => {
    await expect(
      fetchHopGuarded("http://127.0.0.1:3000/secret", {
        resolveHost: async () => ["93.184.216.34"],
        timeoutMs: 1_000,
      }),
    ).rejects.toThrow();
  });
});

describe("usable classification with injected fetch hops", () => {
  it("marks a low status allowed response usable", async () => {
    const outcome = await runFramingCheck("https://target.example.com/", {
      appOrigin: APP_ORIGIN,
      fetchOnce: async () => ({ status: 200, headers: {}, location: null }),
    });
    expect(outcome).toEqual({ usable: true, arrived: true, reasonCode: null });
  });

  it("marks a framing refusal arrived but not usable", async () => {
    const outcome = await runFramingCheck("https://target.example.com/", {
      appOrigin: APP_ORIGIN,
      fetchOnce: async () => ({
        status: 200,
        headers: { "x-frame-options": "DENY" },
        location: null,
      }),
    });
    expect(outcome).toEqual({ usable: false, arrived: true, reasonCode: "FRAMING_REFUSED" });
  });

  it("marks an error status arrived but not usable", async () => {
    const outcome = await runFramingCheck("https://target.example.com/", {
      appOrigin: APP_ORIGIN,
      fetchOnce: async () => ({ status: 404, headers: {}, location: null }),
    });
    expect(outcome).toEqual({ usable: false, arrived: true, reasonCode: "HTTP_ERROR" });
  });

  it("treats no response as not arrived", async () => {
    const outcome = await runFramingCheck("https://target.example.com/", {
      appOrigin: APP_ORIGIN,
      fetchOnce: async () => {
        throw new Error("connection refused");
      },
    });
    expect(outcome).toEqual({ usable: false, arrived: false, reasonCode: "UNREACHABLE" });
  });

  it("follows redirects with a fresh ruling on the final hop", async () => {
    const seen: string[] = [];
    const outcome = await runFramingCheck("https://target.example.com/start", {
      appOrigin: APP_ORIGIN,
      fetchOnce: async (url) => {
        seen.push(url);
        if (url.endsWith("/start")) {
          return { status: 302, headers: {}, location: "/final" };
        }
        return {
          status: 200,
          headers: { "content-security-policy": "frame-ancestors https://app.example.com" },
          location: null,
        };
      },
    });
    expect(outcome).toEqual({ usable: true, arrived: true, reasonCode: null });
    expect(seen).toEqual(["https://target.example.com/start", "https://target.example.com/final"]);
  });

  it("gives up after five redirects without claiming usable", async () => {
    let hops = 0;
    const outcome = await runFramingCheck("https://target.example.com/loop", {
      appOrigin: APP_ORIGIN,
      fetchOnce: async () => {
        hops += 1;
        return { status: 302, headers: {}, location: "/loop" };
      },
    });
    expect(outcome).toEqual({
      usable: false,
      arrived: false,
      reasonCode: "TOO_MANY_REDIRECTS",
    });
    expect(hops).toBe(6);
  });
});
