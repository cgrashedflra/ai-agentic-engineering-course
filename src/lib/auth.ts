import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  SESSION_EXPIRES_IN_SECONDS,
  SESSION_UPDATE_AGE_SECONDS,
  computeTrustedOrigins,
  deriveSharerName,
  normalizeEmail,
} from "./auth-shared";
import { prisma } from "./prisma";

export const trustedOrigins = computeTrustedOrigins({
  baseUrl: process.env.BETTER_AUTH_URL,
  nodeEnv: process.env.NODE_ENV,
  vercelUrl: process.env.VERCEL_URL,
  extraOrigins: process.env.BETTER_AUTH_TRUSTED_ORIGINS,
});

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOrigins,
  session: {
    expiresIn: SESSION_EXPIRES_IN_SECONDS,
    updateAge: SESSION_UPDATE_AGE_SECONDS,
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
  },
  rateLimit: {
    enabled: true,
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (
        (ctx.path === "/sign-in/email" || ctx.path === "/sign-up/email") &&
        typeof ctx.body?.email === "string"
      ) {
        return {
          context: {
            body: {
              email: normalizeEmail(ctx.body.email),
            },
          },
        };
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const email = normalizeEmail(user.email);
          return {
            data: {
              ...user,
              email,
              name: deriveSharerName(email),
            },
          };
        },
      },
    },
  },
  plugins: [nextCookies()],
});
