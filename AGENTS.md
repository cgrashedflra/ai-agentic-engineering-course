<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Client Feedback App

## Stack

- **Language and runtime**: TypeScript in strict mode, Bun 1.3.14 (`packageManager` in `package.json`)
- **Framework**: Next.js 16.5.3 (App Router) with React 19.3.1
- **Installed now**: Tailwind CSS v4 via `@tailwindcss/turbopack`, ESLint with `eslint-config-next`, Biome 2.6.12 for formatting, Lefthook 2.3.3 for Git hooks, Zod for validation, the AWS S3 client packages for Cloudflare R2, Sharp for image parsing, Vitest and Playwright for tests (see `docs/specs/0002-coding-standards-and-tooling.md`)
- **Database and sign in**: Prisma ORM 7.10.1, `@prisma/client`, `@prisma/adapter-pg`, Better Auth 1.7.32, and `@better-auth/prisma-adapter` are installed. The schema and clients live in `prisma/` and `src/lib/` (see `prisma/AGENTS.md`).
- **Image storage**: `src/lib/storage.ts` picks the driver. `STORAGE_DRIVER=local` keeps files on this machine under `LOCAL_STORAGE_DIR` or the `storage` folder at the project root. `STORAGE_DRIVER=s3` uses Cloudflare R2. With no value set, R2 wins when its values are present and local files are the fallback.
- **Decided, not yet installed** (`docs/specs/0001-stack-and-architecture.md`): Vercel hosting. UI libraries follow the narrower rule in spec 0004 (see Rules).
- **Email**: deferred to Release 2, so no email tool is installed yet

## Build approach

Skateboard, ship the thinnest usable whole first, then grow it release by release (`docs/scope/scope.md`).

## Commands

```bash
bun install
bun run dev
bun run build
bun run start
bun run lint
bun run format
bun run format:check
bun run typecheck
bun run test
bun run test:e2e
```

`bun run format` writes formatting fixes with Biome, and `bun run format:check` only checks. `bun run typecheck` runs `tsc --noEmit`. `bun run test` runs the Vitest suites and `bun run test:e2e` runs the Playwright journeys. `bun install` runs the `prepare` script, which installs the Git hooks through Lefthook when a `.git` folder or file is present and skips cleanly when it is not.

`DATABASE_URL` must be set before any command imports `src/lib/prisma.ts`, because that module throws at import time when the value is absent. Use the placeholder in `.env.example` as the shape for your local `.env` value, and keep real values out of git.

`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME` must also be set before sign in and image upload work can run. See `.env.example` for placeholders.

Hooks live in `lefthook.yml`. The `pre-commit` hook formats staged files with Biome, stages the fixes automatically, and then runs ESLint on staged JavaScript and TypeScript files, so a lint failure blocks the commit. The `pre-push` hook runs `bun run lint`, `bun run format:check`, and `bun run typecheck` in that order across the whole project and blocks the push on the first failure. The pre-commit jobs skip cleanly when no staged files match. The pre-push jobs have no staged file filter, so they run across the whole project on every push attempt.

- There is no CI workflow yet, and the Lefthook hooks are local only and can be bypassed with `--no-verify`. Run `bun run lint`, `bun run format:check`, and `bun run typecheck` by hand when you need that check to count.

## Specs

Stored in `docs/specs/`, format `docs/specs/NNNN-title.md`. Scope lives in `docs/scope/scope.md`. Larger specs may use a numbered folder with an `index.md` entry file, as in `docs/specs/0004-design-system-and-ui-foundation/`.

## Rules

- Server Components by default. Add `"use client"` only in small interactive leaves, as in `src/components/landing/site-header.tsx` and `src/components/landing/link-review-form.tsx`.
- Import from `@/*` for `src/*`, as set in `tsconfig.json`.
- Load fonts in `src/app/layout.tsx` with `next/font/google`, and map them to tokens in `src/app/globals.css`. Read `design.md` before changing colours, type, spacing, or shadows.
- Tailwind CSS v4 is CSS first in this project: there is no `tailwind.config.*` file, and theme tokens live in `@theme inline` in `src/app/globals.css` as `--color-*` and `--font-*` variables. Utilities such as `bg-canvas`, `text-ink`, and `font-hand` come from those variable names.
- Meet WCAG AA in new UI: visible focus rings, labelled controls, and status words paired with status colour.
- Hide decorative art from assistive technology with `aria-hidden`, and clip blobs so they never cause sideways scroll.
- Lint settings live in `eslint.config.mjs`, and ESLint is the only linter. Formatting settings live in `biome.json` (two spaces, double quotes, 100 columns, with the Biome linter and assist tools turned off through `linter.enabled: false` and `assist.enabled: false`, so Biome never overlaps the ESLint rules). Type rules live in `tsconfig.json`, and hook rules live in `lefthook.yml`. `next.config.ts` turns on `cacheComponents` and `partialPrefetching`.
- **FigCraft inspection**: When you need facts from a FigCraft design (sizes, positions, spacing, fonts, effects, fills, layout, variables, components), read them with `tools.figcraft.inspect_document`, `tools.figcraft.get_node`, or `tools.figcraft.design_context` — do not take a `screenshot` to find that information. Use `screenshot` only when you actually need to see the visual result.
- **Pattern, Functional and Immutable**: Pure functions by default, so the same input always gives the same output with no side effects. Keep data immutable with `const` and `readonly`, never mutate in place, hold no shared mutable state, and push side effects to the edges where they stay explicit.
- Prefer composition over inheritance and plain functions over classes where a plain function works, and `map`, `filter`, and `reduce` over imperative loops where that reads better. Represent absence with explicit `undefined` unions rather than `null`, return errors explicitly for expected failures rather than throwing, and test pure functions with plain input and output checks.
- Shared UI parts in `src/components/ui` are built from FigCraft values. Do not add shadcn/ui, Radix UI, or an icon library dependency for them. A library may enter only when a consuming feature needs complex behaviour by name, and then it is restyled in full to match FigCraft (see `src/components/ui/AGENTS.md` and `docs/specs/0004-design-system-and-ui-foundation/index.md`).
- Validate server inputs with the Zod schemas in `src/lib/validation.ts`. Keep pure helpers in `src/lib/auth-shared.ts` and `src/lib/links-shared.ts` free of server imports so client forms and server code share one set of rules.
- **Product wording**: `My links` means the sharer's own share links, at `/links`. `My reviews` means links where the signed in user has written pin comments. Never label `/links` as `My reviews`.

## Agent skills

- [prisma-cli](.agents/skills/prisma-cli/): `prisma/skills`, Prisma 7 commands for migrate, generate, db, studio, and mcp
- [prisma-client-api](.agents/skills/prisma-client-api/): `prisma/skills`, Prisma Client queries and transactions
- [prisma-driver-adapter-implementation](.agents/skills/prisma-driver-adapter-implementation/): `prisma/skills`, driver adapter work for the Postgres adapter in use
- [prisma-orm-setup](.agents/skills/prisma-orm-setup/): `prisma/skills`, setup and connection repair while keeping this app on Prisma 7
- [better-auth-best-practices](.agents/skills/better-auth-best-practices/): `better-auth/skills`, Better Auth server and client setup, database adapters, sessions, and plugins
- [better-auth-security-best-practices](.agents/skills/better-auth-security-best-practices/): `better-auth/skills`, rate limits, secrets, CSRF, trusted origins, and secure cookies
- [zod](.agents/skills/zod/): `pproenca/dot-skills`, Zod schemas and validation for server inputs
- [vitest](.agents/skills/vitest/): `antfu/skills`, Vitest tests colocated in `src/**/*.test.ts`
- [playwright](.agents/skills/playwright/): `openai/skills`, Playwright browser automation for the journeys in `e2e/`
- [playwright-cli](.agents/skills/playwright-cli/): `microsoft/playwright-cli`, Playwright CLI browser work for the journeys in `e2e/`
- [playwright-best-practices](.agents/skills/playwright-best-practices/): `currents-dev/playwright-best-practices-skill`, Playwright test practices for the journeys in `e2e/`
- MCP servers: Prisma MCP server (recommended)

## Context files

- [prisma/AGENTS.md](prisma/AGENTS.md) (data layer rules for the schema, migrations, database client, and sign in config)
- [src/components/ui/AGENTS.md](src/components/ui/AGENTS.md) (shared UI part rules and the FigCraft source of truth flow)
- [src/lib/AGENTS.md](src/lib/AGENTS.md) (server logic for sign in, sessions, share links, validation, public tokens, and image storage)
- [src/app/AGENTS.md](src/app/AGENTS.md) (app router pages, route handlers, server actions, and guarded sharer screens)
- [src/components/app/AGENTS.md](src/components/app/AGENTS.md) (signed in app header, shared account menu controls, and manual image upload control)

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
