# Data layer

## Overview

The schema and its migration own the database tables for accounts, share links, and comments. `src/lib/prisma.ts` exports the shared database client, and `src/lib/auth.ts` configures the sign in library on that same client. The generated client lives in `src/generated/prisma/` and that folder is ignored by git.

## Key files

- `prisma/schema.prisma` owns the User, Session, Account, and Verification models from the sign in library, plus ShareLink and Comment with the TargetKind, ActorKind, and PinStatus enums.
- `prisma/migrations/20261226070550_init_data_model/migration.sql` owns the first migration, the row checks, and the parent trigger.
- `prisma/migrations/20261226212629_add_share_link_client_request_id/migration.sql` adds `clientRequestId` to ShareLink with a unique index on owner plus that field.
- `prisma7.config.ts` owns the Prisma config. It loads values from `.env`, points at `prisma/schema.prisma` and `prisma/migrations`, and reads `DATABASE_URL` for the datasource.
- `src/lib/prisma.ts` creates the Postgres adapter from `DATABASE_URL`, builds the client from the generated client, and exports it as `prisma`.
- `src/lib/auth.ts` configures Better Auth with the Prisma adapter for postgresql and turns on email and password sign in.
- `src/generated/prisma/` holds generated client code. Do not edit files in that folder by hand. Regenerate them instead.
- `.env.example` holds the placeholder `DATABASE_URL` value. Real values stay in `.env`, which git ignores.
- `.env.example` also holds empty placeholder values for `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `BETTER_AUTH_TRUSTED_ORIGINS`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME`. Real values stay in `.env`.

## Commands

```bash
bunx prisma generate
bunx prisma migrate dev
```

## Conventions

- The account, session, and verification tables come from the sign in library schema generation. Do not write those tables by hand.
- Project stores `tokenHash` (SHA256 of the public token, still the only verification value for the public route) plus `tokenCiphertext`, an AES-256-GCM encrypted copy of the token used only server side so the owner share action can return the identical public URL. No column stores the plain token. Rows published before ciphertext storage keep `tokenCiphertext` NULL until the owner share action rotates them once. Drafts carry neither value, enforced by the status token checks in the migrations.
- Creation retries reuse one `clientRequestId` per attempt. The unique pair on owner and `clientRequestId` backs the `alreadyCreated` result in `src/lib/links.ts`, so a lost creation response never makes a second row.
- A pin root stores `pinX` and `pinY` as fractions of the preview surface, each from 0 to 1. A reply stores no pin values, and its `parentId` points to a pin root on the same share link.
- Author and resolver entries keep their kind and name snapshots when a user row is removed. Their user links then become absent, while the snapshots remain for display.
- Resolved fields fit the status field in the same row. The migration row checks and the parent trigger enforce rules that the Prisma schema alone cannot state. Keep schema changes and migration rule changes together.
- Deleting a user cascades to owned share links. Deleting a share link cascades to its comments. Deleting a pin root cascades to its replies.
- Image bytes live outside the database in object storage, by the decision in spec 0001. `src/lib/storage.ts` holds the object storage code, and database cascades do not delete stored objects. The feature that deletes a link will own object removal before it deletes the row.

## Gotchas

- Importing `src/lib/prisma.ts` throws an error at import time when `DATABASE_URL` is unset. Anything that imports the client, including `src/lib/auth.ts`, needs that value present.
- A fresh checkout has no generated client, because git ignores that folder. Run `bunx prisma generate` before type checks that cover `src/lib/prisma.ts` can pass.
- `src/lib/auth.ts` is wired up through `src/app/api/auth/[...all]/route.ts` and the sign in and sign up screens in `src/app/sign-in/page.tsx` and `src/app/sign-up/page.tsx`. See `src/lib/AGENTS.md` and `src/app/AGENTS.md` for the routing and session detail.

## Related specs

- `docs/specs/0003-data-model.md` records the data model rules and the migration checks.
- `docs/specs/0001-stack-and-architecture.md` records the stack choices behind this layer.
- `docs/specs/0005-sharer-sign-in/index.md` records the sign in tables in use and the migration for `clientRequestId`.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
