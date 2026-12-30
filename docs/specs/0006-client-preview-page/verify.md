# Verify: client preview page · spec 0006 · revised 2026-12-29

_Steps derived from spec 0006 acceptance criteria and its value sourcing table. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [x] Open a published project preview while signed out → the workspace loads with no sign in redirect, the title card shows the project title, and robots noindex is present → AC-1
- [ ] Open the same preview with a wrong token, and open any address guess for a draft → generic not found page with status 404 and no title, target, pin, or owner facts → AC-1, AC-13
- [x] Visit `/links` and `/links/new` signed in → the generic not found page shows, while `/projects` and `/projects/new` work and screens say project everywhere → AC-2
- [ ] Try to create or save anything with a blank title on either tab → a title field error shows and no row appears in the list → AC-3
- [ ] Create a project with an optional description → the description is stored, and both preview doors show it as small text under the title clipped to two lines → AC-3, AC-11
- [ ] Create a project on the live tab for a site that allows framing → checking words show, then the published result shows the public link, and repeating the same attempt shows already published words with no second link → AC-4
- [x] Create a project on the live tab for a site that refuses framing → the live tab stays, the plain reason shows, no panel appears, and the choices offered are a manual switch to the image tab or save as draft → AC-5
- [x] After that refusal, switch to the image tab by hand → title and link are carried over, uploading an image publishes one project whose preview shows the image and whose visit link opens the site in a new tab → AC-5, AC-6
- [ ] Publish from the image tab with no visit link → the preview shows the image, the browser bar shows the image file name, and no check runs on any link field → AC-6
- [ ] Save a draft with a title alone → it appears in the list with the Draft word, has no sharable link, and its card opens the finish form filled with the title → AC-7, AC-8, AC-9
- [ ] Save a draft from the live tab with a link that fails the check → the finish form shows cannot show live preview with the stored reason, and editing the link and publishing from there works when the new site passes → AC-7, AC-8
- [x] Scan the list → each card is one clickable link, surface words and subtitle show, and no Image needed badge, reason text, or upload button appears anywhere → AC-9
- [x] Click a published card while signed in → the one preview workspace opens by project number, the Share Link button is shown in the header and copies the `/r/<token>` public URL (never the `/projects/<id>` dashboard address), and the preview has no upload control → AC-10, AC-11
- [ ] Open each published center mode (embed, image with visit link, image with no link, cannot show with a false pair) → browser bar with dots, lock, address or file name, and a working expand button; the live address opens the target in a new tab → AC-11
- [x] Publish a live project → the stored row carries `framingAllowed` and `framingCheckedAt` together from the publish action, the preview opens in embed mode from that ruling, no check route request runs on open, and no checking state shows for the published project → AC-11, AC-12, AC-14
- [x] Store a published project with no image group and the ruling pair absent → the database rejects the row → AC-12, AC-14
- [ ] As another signed in user, open a foreign project id on the finish route and the owner preview → generic not found page both times → AC-8, AC-10, AC-13

## Commands

- [x] `bun run lint` → clean → AC-14
- [x] `bun run format:check` → clean → AC-14
- [x] `bun run typecheck` → clean → AC-14
- [x] `bun run test` → reason classification, mode derivation, publish ruling pair storage, database rejection with the pair absent, description storage, image race cleanup, draft, finish, ownership, and retry suites pass → AC-14
- [x] `bun run test:e2e` → creation failure prompt, manual tab switch, draft save and finish, draft not sharable, card clicks, owner preview, list without upload, and published live preview journeys pass → AC-14

## Value sourcing spot checks

- [x] Publish rulings and reasons follow the guarded fetch result for the app origin, never a client claimed result → AC-4, AC-5, AC-13
- [x] The plain public link appears in a publish result and in the public preview address at `/r/[token]`; the database stores its SHA256 hash for verification plus an AES-256-GCM ciphertext for owner retrieval, never the plain token, and no payload or log carries the ciphertext or key; drafts return project ids only → AC-7, AC-8, AC-13
- [x] List cards carry no token hash, storage key, or public link → AC-9, AC-13
- [x] Surface picture addresses are signed per page load and minted from the one stored image key server side only → AC-11, AC-13
- [x] Share Link is always shown and copies the identical `/r/<token>` URL on both doors: the current address on the public preview, and on the owner preview the server action result after decrypting the stored ciphertext and hash-checking it; a foreign owner gets not found, and a row with no usable ciphertext rotates once then serves the same link → AC-10, AC-11, AC-13

## Acceptance criteria coverage

- AC-1 … covered by the first two UI steps · AC-2 … covered by the removed path step · AC-3 … covered by the blank title and description steps · AC-4 … covered by the live publish step · AC-5 … covered by the refusal and tab switch steps · AC-6 … covered by the image publish steps · AC-7 … covered by the draft save steps · AC-8 … covered by the draft finish and foreign id steps · AC-9 … covered by the list scan step · AC-10 … covered by the published card click step · AC-11 … covered by the center mode and description steps · AC-12 … covered by the ruling pair publish step, the database rejection step, and the migration checks in the database tests · AC-13 … covered by the wrong token, foreign id, and spot check steps · AC-14 … covered by the command steps

## Run notes

- 2026-12-30 develop run: migration `20261229120000_project_model_drafts` applied through `prisma migrate deploy` and confirmed live by database introspection (Project table, status and reason columns, and checks present, with 29 legacy rows backfilled as Published) → AC-12
- `bun run test` → 132 passed → AC-14
- `bun run test:e2e` for `client-preview.spec.ts` → 4 passed, covering the image preview, the blocked reason with manual tab switch, the draft finish and owner preview journeys, and the seeded embed preview → AC-1, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10, AC-11, AC-14
- `bun run test:e2e` for `sharer-sign-in.spec.ts` → 8 passed, covering the projects paths, the kept landing address, and the image publish journey → AC-2, AC-3, AC-14
- `bun run lint`, `bun run format:check`, `bun run typecheck`, and `bun run build` → clean → AC-14
- 2026-12-30 share-link retrieval change: migration `20261230120000_add_token_ciphertext` applied through `prisma migrate deploy` and client regenerated; `bun run test` → 137 passed, including token encrypt/decrypt round-trip and tamper cases, publish-time ciphertext storage, owner retrieval returning the identical `/r/<token>` URL, foreign-owner rejection, and legacy rotation stabilizing on the second retrieval → AC-10, AC-13, AC-14. Live owner preview page checked against the running dev server with a seeded throwaway project (200, Share Link shown, no shown-once words; seed user deleted after). Playwright share-button click not run in this pass because the dev server already held port 3000 with server reuse off → AC-14 pending a free-port e2e run.
- 2026-12-30 targeted repair pass: local database reset and all migrations applied, including the fixed `20261229120000_project_model_drafts` pair check and title cap plus `20261230130000_add_project_description`; `bun run test` → 140 passed, including description storage, database rejection of a published live row without the ruling pair, and image publish and image draft save race cleanup; `bun run lint`, `bun run format:check`, and `bun run typecheck` → clean → AC-2, AC-3, AC-11, AC-12, AC-14. Browser e2e not run in this pass.
- 2026-12-30 check verify run: `bun run lint`, `bun run format:check`, and `bun run typecheck` clean; `bun run test` → 140 passed across 11 files; `bun run test:e2e` → 12 passed across both suites → AC-14. Direct page probes against the running dev server: a wrong token returned 404, `/links` and `/links/new` returned 404, signed out visits to `/projects` and `/projects/new` redirected to sign in with a projects return target, and a seeded published project at `/r/<token>` returned 200 with noindex, its title, and its description in the page, after which the seed rows were deleted → AC-1, AC-2, AC-11. Steps not driven in a browser in this pass stay unticked above, even though the matching server suites passed.
