import { describe, expect, it } from "vitest";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  SESSION_EXPIRES_IN_SECONDS,
  SESSION_UPDATE_AGE_SECONDS,
} from "./auth-shared";

process.env.DATABASE_URL ??=
  "postgresql://user:password@localhost:5432/client_feedback_app?schema=public";
process.env.BETTER_AUTH_SECRET ??= "test-secret-with-at-least-32-characters!!";
process.env.BETTER_AUTH_URL ??= "http://localhost:3000";

const { auth, trustedOrigins } = await import("./auth");

describe("auth config", () => {
  it("pins the 75 day session span and 24 hour refresh", () => {
    expect(auth.options.session?.expiresIn).toBe(SESSION_EXPIRES_IN_SECONDS);
    expect(auth.options.session?.updateAge).toBe(SESSION_UPDATE_AGE_SECONDS);
  });

  it("pins password bounds on the server", () => {
    expect(auth.options.emailAndPassword?.minPasswordLength).toBe(PASSWORD_MIN_LENGTH);
    expect(auth.options.emailAndPassword?.maxPasswordLength).toBe(PASSWORD_MAX_LENGTH);
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    expect(PASSWORD_MAX_LENGTH).toBe(128);
  });

  it("keeps rate limiting on", () => {
    expect(auth.options.rateLimit?.enabled).toBe(true);
  });

  it("trusts the exact app origin only", () => {
    expect(trustedOrigins).toContain("http://localhost:3000");
    expect(trustedOrigins.some((origin) => origin.includes("*"))).toBe(false);
  });
});
