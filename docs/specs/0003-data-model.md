# 0003. Data model

**Date**: 2026-12-26
**Status**: Accepted

> **Superseded in part (2026-12-30, by spec 0006 AC-10/AC-12/AC-13)**: the Project table now also stores `tokenCiphertext`, an AES-256-GCM encrypted copy of the public token used only server side so the owner share action can return the identical public URL. AC-3 below still holds as written — a visit is found by hashing the presented token against `tokenHash`, and no column stores the plain token. Statements below that the sharer cannot read the public link back after creation (Summary, AC-3 context, and consequences) are superseded for the owner retrieval path only; list payloads still carry no token, hash, or ciphertext.

## Summary

You will add share link and comment tables to the Postgres database you already picked, using Prisma to map database rows to TypeScript objects. Sharer accounts stay in the tables that the sign in library manages, and uploaded image files stay in R2 storage with their facts on the link row. Pins store their spot as fractions (numbers from 0 to 1) of the preview surface, public links store only a hash (a one way scrambled form) of the random token in the address, and fields for resolving pins, closing comments, and link expiry exist from day one without Release 1 screens using them.

## Context

Feature 3 in `docs/scope/scope.md` asks for the core entities that Release 1 screens will depend on: sharer accounts, share links, comments with pin spots, replies, and a client name on each comment. Its done rule is that the entities support Release 1 and later releases without a breaking migration, and a pin stays tied to its spot when the view size changes. If this decision waits, the sign in, preview, and pin comment features will each invent their own fields and ownership rules, and the corrections will land as hurried schema changes after screens depend on them.

The stack is already decided in spec 0001, with Prisma on Prisma Postgres, Better Auth for sharer sign in, and Cloudflare R2 for uploaded images, but none of that is installed yet and the current code holds landing pages only. Account and session rows therefore belong to the sign in library, while this feature owns link and comment rows and the links between them. The live page preview method is still open for Feature 6, so the model must hold a live web page link and an uploaded image link in one coherent shape without forcing that preview choice today. Strong consistency inside one database matters here, since a thread, its pin spot, and its place in posting order must read back as one consistent set of rows.

Scope also names what comes after Release 1: resolving and reopening pins, closing comments, setting link expiry, and email notices in Release 2, with projects, PDF files, password protected links, and billing deferred. Clients reach a link with no account and prove nothing about identity beyond a display name they type, so the sharer who owns a link needs a way to remove unwanted pin threads. No regulated data scope applies to this product, and no compliance rule shapes the fields beyond keeping client emails and plain link tokens out of comment rows.

## Requirements

**User stories**:

- As a sharer, I want each share link tied to my account so that later screens show only my links and let me manage them.
- As a client with a share link, I want my name, my words, and my pin spot saved together so that the sharer sees feedback in the right place.
- As the sharer owning a link, I want to remove a wrong or unwanted pin thread so that mistakes do not stay on the preview.
- As a maintainer adding Release 2, I want resolve and link control fields present while Release 1 ships so that later work adds behavior without reshaping tables.

This feature ships schema and migration only. Screens, endpoints, uploads, and preview rendering belong to Features 5, 6, and 7.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: The Prisma schema defines ShareLink and Comment models related to the Better Auth User model by text id, and account, session, and verification tables come from the sign in library schema generation at install time with no hand written auth tables.
- **AC-2**: A share link holds exactly one target group that fits its kind. A live page link stores a web address and no image fields. An image link stores the R2 storage key, file name, content type, size in bytes, width, and height, and no web address. Mixed and incomplete groups are rejected.
- **AC-3**: The public address token is a random value shown at link creation, only its hash is stored in a unique tokenHash column, and a visit finds the link by hashing the presented token. No column stores the plain token.
- **AC-4**: Pin roots store pinX and pinY values from 0 to 1 inclusive, and replies store neither field. A pin value refers to fractions of preview surface width and height, so the stored spot stays tied to the same surface spot when the window size changes.
- **AC-5**: A reply parentId points to a pin root on the same share link only. Replies under replies and parents from other links are rejected.
- **AC-6**: Every pin and reply stores authorKind, authorName from 1 to 80 trimmed characters, body from 1 to 2000 characters after trimming the edges, createdAt, and updatedAt. Sharer entries also store authorUserId at write time, and client entries store no user id. Comment content has no edit path in Release 1.
- **AC-7**: ShareLink stores optional commentsClosedAt and expiresAt, and Comment stores status with default OPEN plus resolvedAt, resolvedByKind, resolvedByUserId, and resolvedByName. Resolved fields follow the status and actor rules in Key invariants below, and Release 1 leaves them unused, so Release 2 adds behavior with no breaking migration.
- **AC-8**: Database cascade rules delete all comments under a deleted share link and all replies under a deleted pin root. Removing a sharer account cascades owned share links, while authorUserId and resolvedByUserId on entries in other links become absent and their name and kind snapshots remain. Database cascade does not delete R2 objects, so the deleting feature owns image object removal and cleanup failure handling under Key invariants.
- **AC-9**: Lookup paths have indexes for unique tokenHash, owner link lists by ownerId and createdAt, and thread building by shareLinkId, parentId, and createdAt. Title is optional up to 120 trimmed characters, and no stored label column exists, so the list label is title when present and otherwise targetUrl or imageFileName at read time.
- **AC-10**: Rows carry ownerId on ShareLink and kind plus user snapshots on Comment entries, giving later features the values needed to enforce owner only link management and pin removal and to label sharer entries correctly.

## Options considered

### Option 1: One link table and one comment table

One ShareLink table holds both target kinds. One Comment table holds pin roots and flat replies, with pin spots as fractions, author and resolver snapshots, a hashed link token, and Release 2 spare fields present from day one.

**Pros**:

- One owner rule, one link list, and one pin home serve both image links and live page links.
- Fractions fit a tall image today and a live page surface once Feature 6 names that surface.
- Spare fields meet the no breaking migration done rule while adding only a few empty columns in Release 1.

**Cons**:

- Pin and reply rules need database checks plus a parent check in the migration, since one table holds both entry kinds.
- The sharer cannot read back the public link address after creation, because only its hash is stored.

### Option 2: Split tables for each kind and entry

Live page links and image links sit in separate tables. Pin comments and replies also sit in separate tables, each with only the fields that kind needs.

**Pros**:

- Required fields are natural in each table, since pins always carry a spot and replies never do.
- Row rules stay simple, with few nullable fields that need group checks.

**Cons**:

- The owner link list, token lookup, status rules, and delete rules must run in two places.
- Building one thread queries two tables and joins replies to pins by a separate rule.

### Option 3: Pixel spots, plain token, Release 1 fields only

The smallest schema stores pin spots as pixel distances, stores the public token itself, and adds only the fields Release 1 needs now.

**Pros**:

- Fewer columns and rules to build today.
- The stored token can be shown again in the link list, so a sharer can copy the address later.
- Pixel spots match a captured surface at the size where the pin was placed.

**Cons**:

- The resize rule needs a stored surface size and later conversion, which creates a second source of truth for one spot.
- A copied database hands out every working public link, since plain tokens are inside it.
- Release 2 status and expiry fields arrive through a later migration, against the done rule for this feature.

## Decision

**Chosen option**: Option 1: One link table and one comment table

The database will hold one ShareLink table and one Comment table beside the Better Auth account tables, with image bytes in R2, pin spots stored as surface fractions, only a hash stored for the public link token, flat replies under pin roots, and Release 2 spare fields present but unused in Release 1.

## Rationale

The product data is relational, with owners, links, pin roots, and replies in fixed relations, so one Postgres database through Prisma keeps thread reads and cascade deletes consistent in single transactions. Fractions answer the resize force directly, because a spot stored as a share of surface width and height stays on the same surface feature at any window size, while pixel spots would need a second stored size to convert from. A hashed token answers the public link force, since anyone with the address can open the preview and a leaked database then reveals no working addresses. Spare status and time fields answer the future force from scope, because Release 2 resolve and link control behavior can be added on fields that already exist, while email notices still need their own later design and get no table here.

Your choice that the link owner can remove pin threads replaces my first recommendation of no changes after posting. It needs no new schema beyond cascade delete, and it gives the sharer a way to remove mistakes and unwanted entries without deleting the whole link. The cost lands in Feature 7, which must build that delete action for the link owner and keep editing out of Release 1.

Settled calls inside this model, each with its runner up: cuid text ids for app tables, since they match the text ids Better Auth uses and the runner up uuid values add length with no gain here; Float storage for pin fractions, since click measurements need no exact decimal storage and the runner up Decimal adds weight without visible benefit; a 120 character cap on title, since link lists need bounded labels and the runner up no cap invites abuse; http and https only for live page addresses, since later preview code may fetch or embed that address and the runner up accepting any address admits unsafe schemes; ActorKind plus name snapshots on author and resolver fields, since sharer history must survive account removal and the runner up deriving kind from a user id loses that marker when the user link is set absent; and database checks plus a parent check in the migration, since invariants must hold even when a future write path forgets validation, where the runner up app validation only is simpler to build and weaker to trust.

## Feature design

**Data model sketch**:

Foreign key means a column that points at a row in another table. Cuid means a short text id made by the app.

- **User and library owned tables**: Better Auth generates User, Session, Account, and Verification models at install time from its current Prisma schema guidance. Expected User fields from that library schema are id (String primary key), name, email, emailVerified, image (optional), createdAt, and updatedAt. This spec adds no fields to User.
- **ShareLink**: id (String primary key, cuid), ownerId (String foreign key to User, required, cascade delete with the user), tokenHash (String unique and required), title (String optional, max 120 characters after trimming), targetKind (TargetKind required, LIVE_PAGE or IMAGE), targetUrl (String optional, required for LIVE_PAGE, absent for IMAGE), imageStorageKey (String optional, required for IMAGE, absent for LIVE_PAGE), imageFileName (String optional, same group rule), imageContentType (String optional, same group rule), imageSizeBytes (Int optional, same group rule, above zero), imageWidth (Int optional, same group rule, above zero), imageHeight (Int optional, same group rule, above zero), commentsClosedAt (DateTime optional, Release 2 spare), expiresAt (DateTime optional, Release 2 spare), createdAt (DateTime required), updatedAt (DateTime required).
- **Comment**: id (String primary key, cuid), shareLinkId (String foreign key to ShareLink, required, cascade delete with the link), parentId (String optional foreign key to Comment, absent for a pin root and set to a pin root id for a reply, cascade delete with the parent), authorKind (ActorKind required, SHARER or CLIENT), authorUserId (String optional foreign key to User, set absent when that user is removed), authorName (String required, 1 to 80 characters after trimming), body (String required, 1 to 2000 characters after trimming the edges), pinX (Float optional, pin roots only), pinY (Float optional, pin roots only), status (PinStatus required, OPEN or RESOLVED, default OPEN), resolvedAt (DateTime optional), resolvedByKind (ActorKind optional), resolvedByUserId (String optional foreign key to User, set absent when that user is removed), resolvedByName (String optional), createdAt (DateTime required), updatedAt (DateTime required).
- **Enums**: TargetKind with LIVE_PAGE and IMAGE, ActorKind with SHARER and CLIENT, PinStatus with OPEN and RESOLVED.
- **Relations and indexes**: One user to many share links as owner, one user to many comments as author and as resolver, one share link to many comments, and one pin root to many replies. Indexes are unique tokenHash on ShareLink, ownerId with createdAt on ShareLink, and shareLinkId with parentId with createdAt on Comment. No index on author or resolver user ids is added, since no scoped feature reads threads by author.

**State transitions**:

- Comment status starts OPEN at creation and stays OPEN through Release 1. In Release 2, OPEN to RESOLVED sets the resolved fields together, and RESOLVED to OPEN on reopen clears them again.
- ShareLink starts with commentsClosedAt and expiresAt absent, and Release 1 never sets them. Link controls in Release 2 will set and clear commentsClosedAt and set expiresAt under their own spec.
- Entry content is written once in Release 1 and never edited. A pin root ends only through owner removal, which deletes its replies with it, or through share link deletion.
- targetKind is fixed at link creation. No scoped feature changes a link from a live page to an image or back.

**API surface**:

This feature exposes no HTTP endpoint and no screen. Its surface is the Prisma schema, the first migration, and the database rules in this section. Write actions and routes belong to the sign in and pin comment features that follow.

| Surface                               | Method               | Key inputs                                | Key outputs                             | Auth                                                 | Key errors                                   |
| ------------------------------------- | -------------------- | ----------------------------------------- | --------------------------------------- | ---------------------------------------------------- | -------------------------------------------- |
| Prisma schema and migration           | database migration   | models, enums, relations, indexes, checks | ShareLink and Comment tables with rules | database credentials at build time                   | invalid rows rejected with constraint errors |
| Owner write rules for later features  | none in this feature | session user id, ShareLink ownerId        | rows scoped to the owning sharer        | signed in sharer rules recorded for Features 5 and 7 | later features deny non owners               |
| Public link lookup for later features | none in this feature | presented plain token, hashed by the app  | ShareLink row found by tokenHash        | possession of the token                              | unknown token finds no row                   |

**Value sourcing**:

| Action                               | Value produced / displayed                           | Source                                                                                                                           |
| ------------------------------------ | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Create a share link in Feature 5     | id, createdAt, updatedAt                             | made by the app and ORM at insert                                                                                                |
| Create a share link in Feature 5     | ownerId                                              | signed in sharer session from spec 0001                                                                                          |
| Create a share link in Feature 5     | plain token in the address, shown once to the sharer | random token made at creation, at least 128 bits of randomness                                                                   |
| Create a share link in Feature 5     | tokenHash                                            | hash of that plain token, stored before the row is saved                                                                         |
| Create a share link in Feature 5     | title, targetKind, targetUrl                         | sharer input at creation                                                                                                         |
| Create a share link in Feature 5     | image fields                                         | uploaded file facts measured at upload, with the storage key from R2                                                             |
| List share links in Feature 5        | list label                                           | title column when present, otherwise targetUrl for live pages or imageFileName for images, derived at read time and never stored |
| Add a pin or reply in Feature 7      | authorKind, authorUserId, authorName                 | signed in account id and name snapshot for sharer entries, typed name with CLIENT kind for client entries                        |
| Add a pin in Feature 7               | pinX and pinY                                        | preview click position in Features 6 and 7, each click offset divided by the surface width or height                             |
| Add a pin or reply in Feature 7      | body, parentId, createdAt                            | writer input, the pin root being answered for replies, and system time at insert                                                 |
| Resolve or reopen a pin in Release 2 | status, resolved fields                              | resolve action supplies actor kind, actor user id when signed in, and actor name snapshot, with system time for resolvedAt       |
| Any row update in later features     | updatedAt                                            | ORM sets the time on each row update                                                                                             |

**Key invariants**:

- Target group fits targetKind exactly, with image size and dimensions above zero. Title, authorName, and body limits are trimmed in the app and backed by database checks where the rule fits in one row.
- tokenHash is unique, and no column stores the plain token. The plain token carries at least 128 bits of randomness before hashing.
- A pin root has absent parentId with both pin values present from 0 to 1 inclusive. A reply has a parentId and no pin values, and its parent is a pin root on the same share link. One row checks cover the absent and present sides, and a parent check in the migration covers the same link and root rules on insert and update.
- Client entries have absent authorUserId. Sharer entries store authorUserId at write time, and that link may later become absent only when the sharer account is removed, while authorKind and authorName snapshots remain.
- Resolved fields fit the status in one row. RESOLVED requires resolvedAt, resolvedByKind, and resolvedByName. OPEN requires all resolved fields to be absent. A CLIENT resolver has absent resolvedByUserId. A SHARER resolver stores resolvedByUserId at resolve time, with the same later account removal rule as author.
- The list label is derived at read time and never stored. No uniqueness rule applies to pin position, body text, or display names, so repeated pins and repeated words stay allowed.
- Cascade rules delete comments with their link, replies with their pin root, and owned links with their sharer account, while author and resolver user links on other links are set absent.
- R2 objects sit outside database cascade. Before a link row is deleted, the deleting feature captures imageStorageKey, deletes that object, and only then deletes the row. A failed object delete stops the deletion with the row intact for retry. A failed row delete after object removal can be retried to finish. Owner account removal collects keys for owned image links before removing the user row.

**Security model**:

- Only the link owner manages a link. Later features must require the session user id to equal ShareLink ownerId for listing own links, deleting a share link, and deleting a pin thread, and the schema carries ownerId plus author and resolver snapshots so those checks and labels have named sources.
- Anyone who possesses the public token gains read and posting access to that one link through later feature actions, since the token is a secret that grants access by possession. Token lookup hashes the presented value and matches tokenHash, and the plain token is never stored.
- A client display name is only typed display text and proves no identity. Later screens must show authorKind in words beside the name, so a client entry that types a sharer name is never mistaken for a sharer entry.
- No client email, password, or account row is stored on comments. No regulated data scope applies, and the only personal text on a comment is the display name its writer typed or the sharer account name snapshot.
- Public posting abuse and rate rules belong to Feature 7, which owns the write actions. This schema gives that feature hard delete by link owner as the removal path and stores no edit history.
- Feature 6 carries a server side request forgery (SSRF) requirement. If live page previews fetch stored addresses from the server, Feature 6 must block private, loopback, and link local target addresses, recheck the address after every redirect, allow http and https only, and cap redirects, timeouts, and response size. This feature stores targetUrl and fetches nothing.

**Configuration required**:

- `DATABASE_URL`: Prisma Postgres connection string for the Prisma CLI and generated client, kept as a secret in local and host environment values, with a placeholder only in `.env.example`.

No new R2 or email configuration belongs to this feature. R2 settings arrive with upload work in Feature 5 under spec 0001.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):

- Happy path: the migration applies to an empty development database, valid live page and image link rows insert, a pin with a reply reads back in posting order, verifies **AC-1**, **AC-2**, **AC-4**, **AC-5**, **AC-6**
- Failure case: a mixed target group, a pin value outside 0 to 1, pin values on a reply, a reply under a reply, a cross link parent, and a 2001 character body are each rejected, verifies **AC-2**, **AC-4**, **AC-5**, **AC-6**
- Lookup paths: hashing a presented token finds its link by unique tokenHash, and the owner and thread indexes exist in the applied migration, verifies **AC-3**, **AC-9**
- Cascade case: deleting a pin root leaves no replies, deleting a link leaves no comments, and removing a test sharer cascades owned links while snapshots remain on other entries, verifies **AC-8**
- Permission support: no plain token column exists, and owner and actor snapshot columns are present on every row for later owner checks, verifies **AC-3**, **AC-10**

## Build plan

One migration lands the whole target model because the tables relate to each other and no screen can use a partial schema for this foundation feature. That is the thinnest usable schema whole for the Skateboard approach before Release 1 features grow on it.

1. [x] Install the Prisma tooling from spec 0001 by adding `prisma` and `@prisma/client` at compatible versions resolved at install time, configure the Prisma Postgres datasource, and add a `DATABASE_URL` placeholder to `.env.example`, satisfies **AC-1**
2. [x] Generate the Better Auth core schema with the Prisma adapter following the library guidance current at install time, and add ShareLink and Comment relations to the User model with the delete actions from Feature design, satisfies **AC-1**, **AC-8**, **AC-10**
3. [x] Write `prisma/schema.prisma` with the ShareLink and Comment models, enums, defaults, relations, and indexes from Feature design, satisfies **AC-2**, **AC-3**, **AC-4**, **AC-6**, **AC-7**, **AC-9**, **AC-10**
4. [x] Generate the first migration and add raw SQL checks for the within row rules plus a parent check trigger for the same link and pin root rules on insert and update, satisfies **AC-2**, **AC-4**, **AC-5**, **AC-6**, **AC-7**
5. [x] Apply the migration to a local development database, run the valid insert, rejection, lookup, and cascade verifications from Critical test scenarios with test rows cleaned up afterward, and run the project lint, format check, typecheck, and build commands with `DATABASE_URL` present, satisfies **AC-3**, **AC-5**, **AC-8**, **AC-9**

## Consequences

**Positive**:

- Features 5, 6, and 7 build on stable tables with named owners, actors, and indexes, instead of inventing fields per screen.
- Pin spots survive window resizing by construction, since fractions refer to the preview surface and not to pixels at one size.
- Release 2 resolve, reopen, comments closed, and expiry behavior can ship on existing fields with no breaking migration.
- A leaked database reveals no working public link tokens, and sharer history on other links survives account removal as kind and name snapshots.

**Negative / tradeoffs**:

- Hash only token storage means the sharer cannot copy a link address from the list after creation. Feature 5 must therefore present the copy link action immediately after creation, while the plain token is available in the creation response, and tell the sharer the address cannot be recovered later.
- One Comment table needs checks and a parent trigger beyond plain foreign keys, so migration SQL carries rules that Prisma schema alone cannot state.
- Hard deletes and reopen clearing of resolved fields lose history. There is no audit table, and a removed pin or link cannot be recovered.
- Typed client names can imitate display strings. Correct labeling depends on later screens showing authorKind in words, not on names alone.

**Neutral**:

- The first Prisma and Better Auth schema install lands with this feature, earlier than the sign in feature that will use accounts at runtime.
- `DATABASE_URL` becomes required local configuration for database work, while app pages in this feature still query no database.
- The preview surface definition remains a Feature 6 decision. Fractions support the choices there without settling the rendering method.

## Follow-up

- [ ] Feature 6 names the exact preview surface that pin fractions refer to when it picks iframe, proxy, or screenshot rendering for live pages, and applies the SSRF protections from Security model to any server side fetching of stored addresses.
- [ ] Feature 5 presents a copy link action immediately after link creation, while the plain token is available, and tells the sharer the address cannot be recovered from the stored hash on later visits to the list.
- [ ] Feature 5 deletes the R2 image object under the ordering rule in Key invariants when a link is deleted or its owner account is removed, and records and retries cleanup failures within that deletion flow.
- [ ] Feature 7 builds owner only pin thread removal with no editing, plus rate limits and abuse handling on public pin and reply writes.
- [ ] Release 2 specs for resolve comments and link controls define transition rules on the spare fields in this spec, and the email spec decides notice data with no table added here.
- [ ] Feature 5 sets the uploaded image allow list and size policy that the stored content type and size fields will enforce at upload time.
