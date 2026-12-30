# Scope: Client Feedback App

A sharer shares a link to a live web page or an image, and a client opens that link with no account, clicks a spot, and leaves a pinned comment with replies in threads.

**Build approach:** Skateboard (ship the thinnest usable whole first, then grow it release by release).
**Workflow:** Prototype (just build, then rely on its own self check and your own eye; nothing runs after it by default). The project default level of rigor. `/architect` is the recommended first stop for a feature with a real decision, but skippable when you already know the build. Any feature can carry its own tag (for example `· Beta`) to do more or less.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use `/develop` and skip `/architect`. You decide when a feature is done._

## At a glance

| #   | Feature                         | Phase      | Status      |
| --- | ------------------------------- | ---------- | ----------- |
| 1   | Stack and architecture          | Foundation | done        |
| 2   | Coding standards and tooling    | Foundation | done        |
| 3   | Data model                      | Foundation | done        |
| 4   | Design system and UI foundation | Foundation | done        |
| 5   | Sharer sign in                  | Release 1  | done        |
| 6   | Client preview page             | Release 1  | in-progress |
| 7   | Pin comments and replies        | Release 1  | planned     |
| 8   | Resolve comments                | Release 2  | planned     |
| 9   | Link controls                   | Release 2  | planned     |
| 10  | Email notifications             | Release 2  | planned     |

## Foundations

### 1. Stack and architecture · done

Spec: [0001](../specs/0001-stack-and-architecture.md)
Code in: `package.json`, `src/app/`
Decide the stack and scaffold a runnable project so every later feature builds on real structure (basis: foundations before features).
**Done when:** the stack is recorded in a spec and the empty scaffold runs locally and passes build.

- [x] Decide the stack (spec): `/architect stack and architecture`
- [x] Scaffold from the decision: `/develop stack and architecture`

### 2. Coding standards and tooling · done

Spec: [0002](../specs/0002-coding-standards-and-tooling.md)
Code in: `package.json`, `biome.json`, `lefthook.yml`, `AGENTS.md`
Capture conventions, then install lint, format, and commit hooks from the real scaffolded project.
**Done when:** root `AGENTS.md` reflects the real stack, and lint and format run clean.

- [x] Capture conventions and tooling choices: `/audit`
- [x] Install the tooling: `/develop tooling`
      Note from the latest check: Biome, Lefthook, the format and typecheck scripts, and both hooks are in place, and lint, format check, and typecheck run clean.

### 3. Data model · done

Spec: [0003](../specs/0003-data-model.md)
Code in: `prisma/schema.prisma`, `prisma/migrations/`, `prisma7.config.ts`, `src/lib/`
Core entities for Release 1: sharer accounts, share links, comments with pin spots, replies, and a client name on each comment (basis: the data model is the costliest thing to redo).
**Done when:** the entities support Release 1 and later releases without a breaking migration, and a pin stays tied to its spot when the view size changes.

- [x] Design it (spec): `/architect data model`
- [x] Build it: `/develop data model`
  - [x] Install Prisma tooling and generate the Better Auth core schema, satisfies **AC-1**, **AC-8**, **AC-10**
  - [x] Write the ShareLink and Comment schema with enums, relations, and indexes, satisfies **AC-2**, **AC-3**, **AC-4**, **AC-6**, **AC-7**, **AC-9**, **AC-10**
  - [x] Land the first migration with row checks and the parent trigger, satisfies **AC-2**, **AC-4**, **AC-5**, **AC-6**, **AC-7**
  - [x] Apply the migration and verify inserts, rejections, lookup, and cascades, satisfies **AC-3**, **AC-5**, **AC-8**, **AC-9**

### 4. Design system and UI foundation · done

Spec: [0004](../specs/0004-design-system-and-ui-foundation/index.md)
Code in: `design.md`, `src/app/globals.css`, `src/components/ui/`, `src/components/landing/`
Visual language, layout, and base components so the preview page and the link list feel like one product, with keyboard use and focus handled from the start.
**Done when:** `design.md` covers type, color, spacing, and components, and base components handle focus and keyboard use at WCAG AA level.

- [x] Design it (spec): `/architect design system and UI foundation`
- [x] Build it: /develop design system and UI foundation
  - [x] M1: Verify FigCraft values (with backup copy and deferred Pattern B note) and apply contrast rulings in the file — satisfies **AC-1**, **AC-6**
  - [x] M2: Mirror full tokens into `src/app/globals.css`, record the mapping table, and update `design.md` — satisfies **AC-2**, **AC-6**, **AC-11**
  - [x] M3: Add the custom SVG icon module and build `Button` + `Input` in `src/components/ui` with states, focus rings, and linked errors — satisfies **AC-3**, **AC-4**, **AC-5**, **AC-8**
  - [x] M4: Build `Badge` + `Avatar`, apply plum ink word color on landing brand buttons, export `figcraft.connect.json`, and pass lint, format, typecheck, automated/visual checks, and boundary audits — satisfies **AC-3**, **AC-5**, **AC-6**, **AC-7**, **AC-9**, **AC-10**, **AC-11**

## Release 1: Smallest usable whole

### 5. Sharer sign in · Beta · done

A sharer creates an email and password account, signs in, and manages a simple list of their own share links, with no projects or folders yet (basis: sign in handles passwords, so this one feature carries a higher tier than the project default; links only keeps Release 1 small).
Spec: [0005](../specs/0005-sharer-sign-in/index.md)
Code in: `src/lib/auth.ts`, `src/app/sign-in/`, `src/app/sign-up/`
**Done when:** a sharer can create an account, sign in and out, create a link to a live page or an uploaded image, and see that link in their list.

- [x] Design it (spec): `/architect sharer sign in`
- [ ] Build it: /develop sharer sign in
  - [x] M1: Auth core, account screens, guards, and landing kept link satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-11**, **AC-12**
  - [x] M2: Web link slice with the clientRequestId migration, list, and one time public link satisfies **AC-7**, **AC-9**, **AC-10**
  - [x] M3: Image link slice with staging upload, server confirmation, and final key copy satisfies **AC-8**, **AC-10**, **AC-12**
  - [ ] M4: Hardening, retry cases, and full Beta test run satisfies **AC-11**, **AC-12**, **AC-13**
- [x] Verify it: /check verify sharer sign in
- [x] Test it: /test sharer sign in

### 6. Client preview page · in-progress

The page a client opens from a shared link, showing the live web page or image with its pins visible, and no account asked for (basis: how to pin on a live page you do not own is a choice with no obvious answer yet).
Spec: [0006](../specs/0006-client-preview-page/index.md)
Code in: `src/app/projects/`, `src/app/r/[token]/`, `src/lib/projects.ts`, `src/lib/framing-check.ts`, `src/lib/preview.ts`, `src/lib/preview-shared.ts`, `prisma/migrations/20261229120000_project_model_drafts/`, `prisma/migrations/20261230130000_add_project_description/`
**Done when:** a client with the link can open the preview, see existing pins in the right spots, and reach every pin and control with a keyboard.

- [x] Design it (spec): `/architect client preview page`
- [x] Build it: /develop client preview page (project revision)
  - [x] M1: Project migration, model rename, and signed in paths with old links routes removed satisfies **AC-2**, **AC-3**, **AC-12**
  - [x] M2: Creation publishing for both surfaces with reason prompt and manual tab switch satisfies **AC-4**, **AC-5**, **AC-6**
  - [x] M3: Draft saving on both tabs and the finish form satisfies **AC-7**, **AC-8**
  - [x] M4: Clickable project list, owner preview by project number, optional description under the preview title, and preview mode trim with legacy checking and later upload removed satisfies **AC-9**, **AC-10**, **AC-11**, **AC-13**
  - [x] M5: Hardening, image race cleanup, database ruling pair test, and full revision test pass satisfies **AC-14**

### 7. Pin comments and replies

The core loop. A client adds a name, clicks a spot, and writes a comment. The sharer and the client reply in threads on that pin.
**Done when:** a client can pin a comment with their name, anyone with the link can reply in that thread, pins stay correct when the view size changes, and empty and error states render clearly.

- [ ] Build it: `/develop pin comments and replies`

## Release 2: Grow the usable whole

### 8. Resolve comments

Let people mark a pin done once the fix lands, and reopen it if it is not right (basis: pin and reply alone ships a usable whole, so closing the loop can wait for the next release).
**Done when:** the sharer or the client can mark a pin done and reopen it, done pins look different, and done pins can be hidden from the preview.

- [ ] Build it: `/develop resolve comments`

### 9. Link controls · needs a decision

Give sharers simple control over a live link: turn comments off, or set a date after which the link stops working.
**Done when:** a sharer can close comments or set an expiry date, a closed or expired link shows a clear message, and clients cannot comment on it.

- [ ] Design it (spec): `/architect link controls`

### 10. Email notifications · needs a decision

Tell the sharer by email when a new comment or reply lands, so feedback does not sit unseen.
**Done when:** the sharer gets an email on each new comment and reply, and the email leads back to the right pin.

- [ ] Design it (spec): `/architect email notifications`

## Deferred

Out of scope for now, kept here so the plan stays honest.

- **Projects and folders**: group links by client or project · needs a decision
- **PDF files**: share PDF files as well as pages and images · needs a decision
- **Password protected links**: ask for a password before the preview opens · needs a decision
- **Product analytics**: count links shared and comments left · needs a decision
- **Billing and plans**: charge later, once the core loop proves useful · needs a decision
- **CI check workflow**: run lint, format check, and typecheck on the git host, since local hooks can be bypassed (from spec 0002)
- **HTML formatting**: enable Biome's experimental HTML formatter if HTML files become part of the app (from spec 0002)
- **Fresh public link remint**: mostly solved by spec 0006 encrypted token storage — owners retrieve the identical public URL server side from the project dashboard, so losing a copied link no longer loses it. Automatic one-time rotation still happens for rows published before ciphertext storage and after an encryption-secret change; a deliberate owner regenerate/revoke action remains future work · from spec 0005, updated by spec 0006
- **Orphan staging cleanup**: sweep abandoned R2 staging objects left by unfinished image uploads and manual image objects · from spec 0005 and spec 0006
- **Framing recheck policy**: recheck stored creation rulings when a site changes its framing stance, plus voluntary manual images on allowed links · from spec 0006
- **Reactions and comment menus**: heart reactions, reply shortcuts, and per comment menus beyond resolve actions · from spec 0006
- **List paging controls**: page past the newest 100 links once a sharer list grows · from spec 0005
- **Spec 0003 word revision**: rename ShareLink, target kinds, and manual image fields to the Project model words (from spec 0006)
- **Spec 0005 word and rule revision**: signed in paths, project words, the required title rule, and draft publishing (from spec 0006)
- **Landing move onto base parts**: rebuild the landing pieces on the shared parts in `src/components/ui` and retire inline focus strings (from spec 0004)

## References

### Project sources

- Your answers in this scoping pass: live page and image previews, a shared link with no client account, pin and reply only in Release 1, a simple link list with no projects, updates in the app only, no link controls in Release 1, email and password accounts for sharers, and WCAG AA accessibility.

### Practices and standards

- Foundations before features, so stack, data model, and design choices land before screens depend on them.
- Skateboard build approach: ship the smallest usable whole first, then grow it release by release.
- WCAG AA: the accessibility target you picked, covering keyboard use, focus, and labels.

## Legend

- **Next step** is the first unticked box under a feature. A feature that needs a decision starts with `/architect`. Any other feature starts with `/develop`. Coding standards and tooling starts with `/audit`.
- **Workflow tiers** set what runs after build. Prototype means nothing runs after it by default. Alpha adds a check of the real app. Beta adds tests. GA adds a fresh review and documentation. A tier tag beside a heading, such as `· Beta`, sets that one feature above or below the project default.
- **Atomic build tasks** live in the spec, never here. Once a spec exists, this file carries only a short rollup of milestones.
- **Status** moves from planned, to in progress, to done. Done means you call it done, at the point your tier suggests.
