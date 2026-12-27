import { describe, expect, it } from "vitest";

process.env.DATABASE_URL ??=
  "postgresql://user:password@localhost:5432/client_feedback_app?schema=public";
process.env.BETTER_AUTH_SECRET ??= "test-secret-with-at-least-32-characters!!";
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";

const { signInRedirectFor } = await import("./session");

describe("signInRedirectFor", () => {
  // covers: AC-6
  it("carries the intended links address and the session ended reason to sign in", () => {
    const target = signInRedirectFor("/links/new");
    const url = new URL(target, "http://localhost:3000");
    expect(url.pathname).toBe("/sign-in");
    expect(url.searchParams.get("redirectTo")).toBe("/links/new");
    expect(url.searchParams.get("reason")).toBe("session-ended");
  });

  // covers: AC-6
  it("falls back to the links list when the intended address is off the app", () => {
    const target = signInRedirectFor("https://evil.example/links");
    const url = new URL(target, "http://localhost:3000");
    expect(url.searchParams.get("redirectTo")).toBe("/links");
  });

  // covers: AC-6
  it("keeps an allowed path with its query and drops any fragment", () => {
    const withQuery = new URL(signInRedirectFor("/links/new?mode=image"), "http://localhost:3000");
    expect(withQuery.searchParams.get("redirectTo")).toBe("/links/new?mode=image");
    const withFragment = new URL(signInRedirectFor("/links/new#top"), "http://localhost:3000");
    expect(withFragment.searchParams.get("redirectTo")).toBe("/links/new");
  });

  // covers: AC-6
  it("uses the links list for the list page itself and for lookalike paths", () => {
    expect(
      new URL(signInRedirectFor("/links"), "http://localhost:3000").searchParams.get("redirectTo"),
    ).toBe("/links");
    expect(
      new URL(signInRedirectFor("/linksXYZ"), "http://localhost:3000").searchParams.get(
        "redirectTo",
      ),
    ).toBe("/links");
  });
});
