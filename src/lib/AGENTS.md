# Shared server logic

## Overview

This folder holds the server logic for sign in, sessions, projects, validation, public tokens, and image storage. Pure helpers that browser and server code both need live here in files with `shared` in the name. Server only files import the database client, the sign in library, Sharp, or the storage client, and they must never be imported from client code.

## Key files

- `src/lib/auth.ts` configures Better Auth on the Prisma client from `src/lib/prisma.ts`. It reads `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`, computes trusted origins, turns on email and password sign in with rate limiting on, sets the session span and password bounds from `src/lib/auth-shared.ts`, normalizes emails in a before hook, derives the stored name in a user create hook, and adds the `nextCookies()` plugin.
- `src/lib/auth-shared.ts` holds pure helpers with no server imports, so forms and server code share them. It owns `normalizeEmail`, `deriveSharerName`, `validateReturnTarget`, and `computeTrustedOrigins`, plus the session and password constants.
- `src/lib/auth-client.ts` creates the browser sign in client and exports `signIn`, `signUp`, `signOut`, and `useSession` for client components.
- `src/lib/session.ts` reads the current session on the server through `auth.api.getSession`. It exports `getSessionUser`, `signInRedirectFor`, and `requireSessionUser`, which redirects to the sign in page with a validated return target and a session ended reason when no session exists.
- `src/lib/validation.ts` owns the Zod schemas for server inputs. It exports `normalizedEmailSchema`, `passwordSchema`, `publishLiveProjectSchema`, `saveLiveDraftSchema`, `publishImageProjectSchema`, `saveImageDraftSchema`, `uploadUrlSchema`, and `projectCursorSchema`, plus `fieldErrorsFromZod` to turn schema failures into field messages. The project schemas share the title rules and cap the optional description at 500 characters.
- `src/lib/projects-shared.ts` holds pure project helpers with no server imports. It owns web address normalization, title defaults, image file name cleaning, claimed image checks, image type sniffing from bytes, staging and final image key parsing, side status words, and the title, size, and pixel limit constants.
- `src/lib/projects.ts` does the server project work. It exports `listProjectsForUser`, `loadDraftProjectForUser`, `getShareablePublicUrlForOwner`, `deleteDraftProjectForUser`, `publishLiveProjectForUser`, `saveLiveDraftForUser`, `publishImageProjectForUser`, and `saveImageDraftForUser`. It accepts an injected framing checker and storage port where useful and defaults to the active ones in `src/lib/storage.ts`. Sharp parses image dimensions on the server during image verification.
- `src/lib/public-token.ts` makes public tokens from 32 random bytes, hashes tokens with SHA256 in hex text, encrypts and decrypts the stored token copy with AES-256-GCM, and builds the public link from the `BETTER_AUTH_URL` origin plus `/r/` plus the token.
- `src/lib/storage.ts` talks to Cloudflare R2 through the AWS S3 client. It exports `isStorageConfigured`, `createStagingUploadUrl`, `createReadUrl`, and `r2StoragePort` with object read, copy, and delete operations. An `R2_ENDPOINT` value overrides the default R2 endpoint and turns on path style addressing, which the fake storage server in `e2e/fake-s3-server.mjs` relies on.
- `src/lib/framing-check.ts` owns the guarded server fetch for live pages, the public address screening per connection, and the framing rulings from response headers.
- `src/lib/preview.ts` owns the token read for the public preview, the owner preview resolution by project id, the people and thread assembly, and the optional description in preview data. Opening a preview reads the stored ruling and runs no framing check.
- `src/lib/storage.ts` also owns the local file driver. `activeStoragePort()` returns the local port or the R2 port, and `createStagingUploadUrl` and `createReadUrl` sign local paths when the local driver is active.
- `src/lib/*.test.ts` holds the Vitest tests for this folder. Tests sit beside the module they cover, and `src/lib/projects-integration.test.ts` and `src/lib/preview-integration.test.ts` exercise the project and preview paths against the database with injected storage and framing checks.

## Commands

```bash
bun run test
```

## Conventions

- Pure helpers that client code needs live in `src/lib/auth-shared.ts`, `src/lib/projects-shared.ts`, and `src/lib/preview-shared.ts`. Keep those files free of server imports, database access, and storage calls so forms can import them safely.
- The owner of a project always comes from the verified session. Functions in `src/lib/projects.ts` take a user id from the caller, never from form input, and every project read and write filters by that owner.
- One request attempt carries one `clientRequestId` made in the browser. A retry of the same attempt reuses that id, and a fresh attempt made on purpose gets a fresh id. Project creation looks up owner plus `clientRequestId` first and reuses the matching row, while a unique race maps to `alreadyPublished` for publish paths or the existing draft result for draft saves.
- The public token is stored two ways and never in plain form: its SHA256 hash in `tokenHash` is the only verification value, and an AES-256-GCM ciphertext in `tokenCiphertext` (see `src/lib/public-token.ts`) lets the owner retrieve the identical public URL server side. The encryption key is derived server side from `TOKEN_ENCRYPTION_KEY` when set, otherwise `BETTER_AUTH_SECRET`; never expose or log the key, the ciphertext, or the plain token outside the owner_checked retrieval response. `getShareablePublicUrlForOwner` in `src/lib/projects.ts` decrypts and hash-checks before returning, and rotates a published row with no usable ciphertext once. Never store or log the plain token, a hashed token, a session token, a signed upload address, storage credentials, or the auth secret.
- Server inputs pass through the Zod schemas in `src/lib/validation.ts` before project work runs. Browser checks stay as a first pass only, and the server rejects input that breaks the same rules, including descriptions over 500 characters.
- Claimed image type and size from the browser are preliminary only. Publish and draft save with a staging key reads the staged object bytes, sniffs the real type from those bytes, and parses width and height with Sharp under the pixel limit. The sniffed type must match the staging key ending and the parsed format.
- Verifying a staged image copies the verified object from its staging key to a final key under `images/<userId>/` with the same object id before the guarded row write. When the row write loses a race or fails, the copied final object is deleted quietly when no saved row points at it, and the staged object stays for a safe retry. A successful write saves the row pointing at the final key and then deletes the staged object and any replaced final object.
- Listing returns only the signed in sharer projects, newest first by `createdAt` with the row id as tiebreak, capped at 100 rows with a cursor for later pages. List items carry the id, title, status, surface, target label in plain text, and creation date. They never carry a public token, a token hash, a token ciphertext, or a storage key.
- Emails are trimmed and lowered in case before lookup and storage. The stored name is derived on the server from the email local part with a fallback of `Sharer`, and it overrides any name sent by the client. Password length rules live in the library config constants in `src/lib/auth-shared.ts`, not in the browser alone.
- Return targets pass through `validateReturnTarget` and must name `/projects` or a path under `/projects/`. Anything else falls back to `/projects`. Trusted origins are computed as exact origins only, and values with a wildcard never enter the trusted set.

## Gotchas

- Importing `src/lib/prisma.ts` throws when `DATABASE_URL` is unset. The auth, session, and project modules reach that client, so tests and dev runs that touch them need the value present and a generated client. See `prisma/AGENTS.md`.
- Sign in work also needs `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` in the environment. Image uploads need `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME`. `.env.example` holds placeholders for all of these values.
- Public links are minted under `/r/` and read by the preview route from spec 0006. `src/lib/preview.ts` owns the token read, owner preview resolution, people and thread assembly, and description; `src/lib/framing-check.ts` owns the guarded fetch and framing rulings. Opening a published preview runs no framing check. See `src/app/AGENTS.md`.
- A signed upload address is a bearer secret that lasts 5 minutes. Anyone holding it can PUT to the staging key until it expires, so confirmation trusts only the bytes it reads at confirmation time. Keep signed addresses out of logs.
- The R2 bucket stays private. Bucket setup, scoped credentials, and the CORS rule that allows PUT from approved app origins live outside this code and are recorded in spec 0005. No object storage code deletes stored objects when a database row is deleted. The feature that deletes a project will own object removal first.
- Playwright starts `e2e/fake-s3-server.mjs` and passes test storage values to the dev server when `R2_BUCKET_NAME` is unset. See `playwright.config.ts` before you change storage tests.

## Agent skills

- [cf-cli](../../.agents/skills/cf-cli/): `cloudflare/skills`, Cloudflare CLI guidance for R2 bucket work in this area
- [sharp](../../.agents/skills/sharp/): `clasen/skills`, Sharp image processing for server side metadata parsing in this area

## Related specs

- `docs/specs/0006-client-preview-page/index.md` records the project model, projects routes, optional description, preview reads, and stored framing rulings.
- `docs/specs/0005-sharer-sign-in/index.md` records the sign in, upload, and security rules for this folder.
- `docs/specs/0003-data-model.md` records the tables and migration checks behind these functions.
- `docs/specs/0001-stack-and-architecture.md` records the stack choices behind this layer.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
