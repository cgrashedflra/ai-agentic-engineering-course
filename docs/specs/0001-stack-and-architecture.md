# 0001. Client Feedback App stack and architecture

**Date**: 2026-12-24 **Status**: Accepted

## Summary

You will build the Client Feedback App as one full stack TypeScript web app using Bun as the runtime and package manager, Next.js 16 (App Router), Zod for input validation, Prisma ORM on Prisma Postgres, Better Auth for sharer sign in, Cloudflare R2 for uploaded images, and Vercel for hosting. This single app keeps setup small for a Skateboard release (shipping the thinnest usable whole first) while leaving room on the server for live page previews in Feature 6. Email notifications stay deferred until Release 2, and Vitest plus Playwright cover testing for the higher Beta bar on Feature 5 (sharer sign in).

## Context

> Premise note: This stack spec intentionally leaves the live web page preview method open for Feature 6 (client preview page), because choosing between direct iframe embedding, a server proxy, or screenshots is its own load bearing decision. Choosing a server capable framework and host keeps both paths open without locking you in today.

You are starting a new product from scratch with no existing codebase. The product lets a sharer create an email and password account, share a link to either a live web page or an uploaded image, and let a client open that link with no account to leave pinned comments and threaded replies.

Several forces from `scope.md` shape the foundation:

- **Skateboard approach**: Release 1 ships only sharer sign in, a simple link list with no projects, client preview, and pin comments with replies. Extra infrastructure slows down the first usable whole.
- **Mixed rigor tiers**: The project defaults to Prototype (fast build and visual check), while Feature 5 (sharer sign in) carries Beta because it handles user passwords and sessions. That means the stack needs a real test runner before Feature 5 ships.
- **Accessibility target**: `scope.md` commits to WCAG AA (strong keyboard navigation, visible focus states, and accessible labels) from the first UI foundation.
- **Unknown preview mechanism**: Live web pages that you do not own often block iframe embedding. Because Feature 6 will settle how those pages render, the stack must allow server side fetching or rendering later without requiring a rewrite.
- **Deferred features**: Email notifications (Release 2), link controls (Release 2), projects, PDFs, password protected links, and billing are all out of scope for Release 1. Do not provision services for them until needed.

Without this decision recorded, Feature 2 (coding standards and tooling), Feature 3 (data model), and Feature 4 (design system) have no concrete runtime, database, or component library to build against.

## Options considered

### Option 1: Full stack Next.js 16 monolith on Vercel with Bun, Prisma Postgres, Better Auth, and Cloudflare R2

One TypeScript repository uses Bun for local runtime and package management, Next.js 16 for pages, server actions, route handlers, and authentication, Zod for runtime validation, Prisma ORM on Prisma Postgres (managed PostgreSQL billed per operation), Better Auth for accounts inside that same database, Cloudflare R2 for uploaded images with free egress, and Tailwind CSS v4 with shadcn/ui for accessible primitives.

**Pros**:

- Single language, repository, and deployment pipeline keep the Release 1 Skateboard loop fast to build and debug (basis: monolith first pattern).
- Bun gives very fast installs and script execution during local development.
- Better Auth keeps password hashes and sessions in your own Postgres tables with no per user fees or external vendor lock in (basis: project scope, email and password accounts).
- Prisma Postgres bills per operation with a free tier of 200,000 operations and 2 GB storage, which fits low initial traffic well (basis: verified comparison docs).
- Cloudflare R2 avoids internet egress charges when clients load shared images (basis: verified R2 pricing comparison).

**Cons**:

- Next.js server functions are stateless with execution time limits, so heavy screenshot rendering in Feature 6 would require a separate worker if that path is chosen.
- Prisma Postgres bills per query operation, so chatty polling loops in future real time features would need careful cost monitoring.
- Better Auth is self managed, so you are responsible for keeping the package and security defaults updated.
- Some Node focused tooling on Vercel (or specific Prisma and Next.js edge cases) may still target Node.js first, so verify Bun runtime compatibility during scaffolding.

### Option 2: Separate frontend SPA and standalone Node backend API

A Vite React single page app talks to a separate Express or Fastify API server deployed independently, with a persistent container database connection and the same Better Auth and R2 layers.

**Pros**:

- Clean separation between browser UI and backend API, plus an always on Node process if Feature 6 needs headless browser screenshots.
- Predictable server memory and long running request behavior with no serverless cold starts.

**Cons**:

- Two builds, two deployments, cross origin cookie configuration, and extra API boilerplate slow down the Release 1 Skateboard delivery.
- Pays for an always on server even when traffic is near zero during early prototyping.

### Option 3: Next.js 16 on Supabase (Postgres, Auth, and Storage in one vendor)

Use Supabase to bundle managed PostgreSQL, Supabase Auth, and Supabase Storage behind one dashboard and SDK.

**Pros**:

- Fewer vendor accounts and environment variables to configure on day one.
- Built in realtime subscriptions could simplify live comment updates if added later.

**Cons**:

- Couples authentication and file storage to one vendor platform, and Supabase Storage charges egress fees beyond the free allowance.
- Using Prisma ORM alongside Supabase's own client creates two overlapping data access layers to manage.

## Decision

**Chosen option**: Option 1: Full stack Next.js 16 monolith on Vercel with Bun, Prisma Postgres, Better Auth, and Cloudflare R2

You will build a single full stack TypeScript monolith using Bun as the runtime and package manager, Next.js 16 (App Router) with React 19, Zod for runtime input validation, Tailwind CSS v4 and shadcn/ui, Prisma ORM on Prisma Postgres, Better Auth for sharer accounts, Cloudflare R2 for uploaded images, Vercel for hosting, and Vitest plus Playwright for testing (basis: Skateboard build approach, `scope.md` requirements).

**Implementation skills**: `better-auth-best-practices` (`better-auth/skills`, install into project skills directory when scaffolding)

## Rationale

Option 1 gives you the fastest path to a working Release 1 while keeping every hard boundary clean. A single monolith removes the deployment, cookie, and type sharing overhead of Option 2, which directly serves the Skateboard approach. Pairing Bun as runtime and package manager with Zod keeps local iteration fast and ensures every server action and form shares one runtime validation contract.

Compared to Option 3, pairing Prisma ORM directly with Prisma Postgres avoids managing two competing database clients, and Cloudflare R2 eliminates egress surprises for public client image previews. Running Better Auth inside your own Postgres database respects the Feature 5 Beta bar: you avoid rolling your own auth (a major security failure mode) while owning all user, session, and account tables with no recurring per user pricing.

Keeping Next.js 16 on Vercel gives you both static and server side execution, so Feature 6 can later choose iframe embedding, a lightweight proxy route, or an external screenshot service if needed. Deferring the email provider until Feature 10 keeps Release 1 free of unused SDKs, and leaving environment variable names to each feature spec keeps this stack decision focused.

## Proposed stack

| Layer                       | Choice                                  | Reason                                                                                                                                                                                                                             |
| --------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture                | Monolith (single repo)                  | Simplest shape to build, debug, and deploy for Release 1 before any scale bottleneck exists.                                                                                                                                       |
| Runtime and package manager | Bun                                     | Fast installs, script execution, and local TypeScript runtime in one tool.                                                                                                                                                         |
| Language                    | TypeScript                              | Shared types across database schema, server logic, and browser UI catch mistakes early.                                                                                                                                            |
| Framework                   | Next.js 16 (App Router) and React 19    | Largest React ecosystem, built in image and font tools, and flexible server handlers for Feature 6 (basis: verified Next.js docs).                                                                                                 |
| Input validation            | Zod                                     | Shared runtime schema validation for server actions, route handlers, and shadcn/ui forms.                                                                                                                                          |
| Styling and UI              | Tailwind CSS v4 with shadcn/ui          | Fast styling with accessible focus and keyboard primitives to meet WCAG AA in Feature 4.                                                                                                                                           |
| Primary DB                  | Prisma Postgres                         | Managed PostgreSQL with per operation billing, a generous free tier (200,000 ops, 2 GB), and zero instance sizing (basis: verified Prisma Postgres comparison).                                                                    |
| ORM                         | Prisma ORM                              | Schema first modeling, type safe generated client, migrations, and visual data browsing (basis: verified ORM comparison).                                                                                                          |
| Auth                        | Better Auth                             | Open source, TypeScript native email and password auth stored directly in Prisma Postgres with `app/api/auth/[...all]/route.ts` and `proxy.ts` for Next.js 16 route protection (basis: verified Better Auth skill and comparison). |
| File storage                | Cloudflare R2                           | S3 compatible object storage with free internet egress and a 10 GB monthly free allowance for shared images (basis: verified R2 comparison).                                                                                       |
| Hosting                     | Vercel                                  | Native Next.js 16 support, preview deployments, and simple environment variable management.                                                                                                                                        |
| Email                       | Deferred to Feature 10                  | Release 1 notifies in the app only, so no email SDK or provider is installed yet (basis: `scope.md`).                                                                                                                              |
| Testing                     | Vitest and Playwright                   | Fast unit and integration checks plus real browser keyboard and pin flow tests for Feature 5 Beta.                                                                                                                                 |
| Observability               | Vercel logs (lightweight for Prototype) | Built in runtime logs cover Release 1; add structured error tracking once traffic grows.                                                                                                                                           |

## Consequences

**Positive**:

- One repository, one build, and one hosting dashboard get the Release 1 Skateboard whole running quickly.
- Bun speeds up local package installs and developer feedback loops.
- Owned authentication data in Prisma Postgres avoids per user vendor fees as sharer counts grow.
- Zero egress fees on Cloudflare R2 keep image sharing predictable even when client links are widely viewed.
- Zod validation, accessible UI primitives, and Playwright testing are planned before Feature 4 and Feature 5 begin.

**Negative / tradeoffs**:

- Serverless function limits on Vercel mean a headless browser screenshot approach in Feature 6 would need a separate worker service rather than running inline.
- Bun runtime compatibility with Prisma ORM and Next.js 16 on Vercel must be checked during scaffolding; Node.js remains the fallback runtime in production if any library requires it.
- Prisma Postgres bills per database operation, so unoptimized polling or N+1 queries could raise costs later.
- Cloudflare announced on December 8, 2026 that R2 Standard storage pricing increases from \$0.015 to \$0.0185 per GB per month starting January 1, 2027 for new pay as you go accounts (internet egress remains free).
- Self managed Better Auth requires you to keep the package updated and configure rate limiting, secure cookies, and secret rotation correctly in Feature 5.

**Neutral**:

- Four separate services are involved at production launch (Vercel, Prisma Postgres, Cloudflare R2, and your git host), though all offer free tiers for initial development.
- Better Auth generates its own tables (`user`, `session`, `account`, `verification`) inside the Prisma schema, which Feature 3 (data model) should account for.
- Specific environment variable names are defined in each feature spec that introduces them rather than here.
- This spec covers stack selection only; the scaffold steps execute under `/develop` for Feature 1.

## Follow-up

- \[ \] Install the `better-auth/skills` (`better-auth-best-practices`) skill before Feature 5 starts, and record it in `AGENTS.md` under `## Agent skills` (root for project wide conventions, or `src/auth/AGENTS.md` for auth specific rules).
- \[ \] Optionally connect the selected MCP servers in your editor settings before building: Prisma Postgres MCP (`https://mcp.prisma.io/mcp`, OAuth), Vercel MCP (`https://mcp.vercel.com`, OAuth), Cloudflare MCP (`https://mcp.cloudflare.com/mcp`, OAuth), and Cloudflare Docs MCP (`https://docs.mcp.cloudflare.com/mcp`, no auth). Flag them in `AGENTS.md` once connected.
- \[ \] Verify Bun runtime compatibility with Next.js 16 and Prisma ORM during Feature 1 scaffolding (keeping Node.js as production fallback on Vercel if needed).
- \[ \] Note R2 Standard pricing update taking effect January 1, 2027 (\$0.0185 per GB per month, egress still free) when estimating production storage cost.
- \[ \] Revisit serverless execution limits and caching during Feature 6 (client preview page) if server side screenshots or heavy HTML proxying are chosen.
- \[ \] Run `/audit` and `/develop tooling` (Feature 2) right after scaffolding so `AGENTS.md`, lint, format, and commit hooks match the real Bun, Next.js 16, and Prisma setup.

## References

**Project sources**:

- `scope.md`: Client Feedback App scope (Skateboard build approach, Prototype default tier, Feature 5 Beta tier, email and password sharer accounts, no client account, WCAG AA accessibility, deferred email notifications and link controls).

**Practices & standards**:

- Monolith first architecture for small greenfield products.
- Relational database as the default store for structured data with foreign keys and constraints.
- Use a proven authentication library instead of writing password hashing and session management from scratch.
- Object storage for user uploaded images rather than storing binary files inside the relational database.

**Links** (web verified during Stage c):

- TanStack Start vs Next.js (includes Next.js 16.3 notes): https://tanstack.com/start/latest/docs/framework/react/start-vs-nextjs
- Neon vs Supabase vs Prisma Postgres comparison: https://www.prisma.io/compare/neon-vs-supabase
- Drizzle vs Prisma ORM in 2026: https://makerkit.dev/blog/tutorials/drizzle-vs-prisma
- Next.js Auth in 2026 (Clerk vs Better Auth vs Auth.js v5): https://blog.codercops.com/blog/nextjs-auth-comparison-clerk-better-auth-2026
- Cloudflare R2 vs Supabase Storage vs S3 (2026): https://adamarant.com/en/blog/cloudflare-r2-vs-s3-vs-supabase-storage-in-2026-which-to-pick
- Better Auth best practices skill: https://github.com/better-auth/skills/blob/main/better-auth/best-practices/SKILL.md
- Remote MCP servers (Prisma Postgres, Vercel, Cloudflare, Cloudflare Docs): https://runelay.com/blog/best-mcp-servers-for-claude-code/
