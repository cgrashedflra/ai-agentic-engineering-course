# App routes and screens

## Overview

This folder holds the App Router pages, the two route handlers, and the server actions for signed in sharer screens. Server pages guard access and read data before rendering. Small client leaves own the forms, the header session state, and the upload interaction. Link logic itself lives in `src/lib/links.ts`. See `src/lib/AGENTS.md`.

## Key files

- `src/app/api/auth/[...all]/route.ts` exports GET and POST handlers from `toNextJsHandler(auth.handler)`. All sign in library calls reach the app through this route.
- `src/app/api/links/upload-url/route.ts` handles POST requests for image upload slots. It checks the session, parses the body with the upload schema, checks the claimed image, returns a 503 response when storage values are missing, and otherwise returns a signed upload address with its staging key and expiry time.
- `src/app/api/links/upload/route.ts` handles PUT requests for the local driver. It checks the session and the signature, limits the body size, and writes the file under the local storage folder.
- `src/app/api/storage/read/route.ts` serves local preview images for signed read paths when the local driver is active.
- `src/app/r/[token]/page.tsx` renders the preview workspace for a valid public token and returns the generic not found page otherwise. The check route beside it runs the legacy framing check once.
- `src/app/links/actions.ts` holds the server actions `createWebLink`, `confirmImageLink`, and `listMyLinks`. Each action checks the session first, redirects to sign in when no session exists, and then delegates to the matching function in `src/lib/links.ts` with the session user id.
- `src/app/links/page.tsx` is the server page for the link list. It guards with `requireSessionUser`, loads the newest links for that user, shows `EmptyStateCreate` when the list is empty, and notes the cap when 100 links are shown.
- `src/app/links/empty-state.tsx` is a client leaf that invites a sharer with no links to create a first link.
- `src/app/links/new/page.tsx` is the server page for link creation. It guards with `requireSessionUser` and renders the client form.
- `src/app/links/new/new-link-form.tsx` is the client creation form with a live page mode and an image mode. It holds one `clientRequestId` per attempt, reads any kept landing address, uploads image bytes directly to the signed address with progress, calls the server actions, and shows a created public link only in its result state.
- `src/app/links/new/new-link-form.tsx` also owns the checking state for web links, the manual image panel for blocked links, the skip recheck path, and the manual confirm at creation.
- `src/app/sign-in/page.tsx` and `src/app/sign-up/page.tsx` are server pages. They read the return target from the request params, validate it, and render the shell from `src/components/auth/auth-shell.tsx` with the matching client form. The sign in page also shows the session ended note when the reason param says so.

## Conventions

- Guard before data. Pages that need a signed in sharer call `requireSessionUser` with the intended path before they read link data. Server actions check the session before they delegate. The owner passed to link functions always comes from the session, never from a form field.
- Guarded pages and account pages set `export const instant = false`. They read session headers or request params, and the current pages all carry that line under the cache settings in `next.config.ts`.
- Return targets arrive as the `redirectTo` param and pass through `validateReturnTarget` in `src/lib/auth-shared.ts` before a form or page uses them. Guards build the sign in address with the validated target plus `reason=session-ended`, and the sign in page shows its note only for that reason.
- A signed out visitor who submits the landing form has the normalized web address kept in browser session storage under `PENDING_LINK_STORAGE_KEY` from `src/lib/links-shared.ts`. Nothing reaches the database at that point. The new link form reads the kept address, fills the web mode for review, and clears the kept value only after a creation succeeds or returns `alreadyCreated`.
- Image mode runs in two steps from the screen. The form asks the upload slot route for a signed address, PUTs the file bytes straight to storage with progress, and then calls `confirmImageLink`. A retry after upload reuses the staging key held in form state and the same `clientRequestId`. A fresh attempt gets a fresh id and clears the staging key.
- The created public link shows in the creation result state with a copy button. Share Link copies the identical `/r/<token>` URL on both preview doors: the current address on the public preview, and on the owner preview (`/projects/[id]`) the `getProjectShareLink` server action in `src/app/projects/actions.ts`, bound with the project id by the owner page, which checks the session, decrypts the stored token ciphertext server side, hash-checks it, and returns the built link. The owner button never copies the dashboard address. The list page never receives a plain token, a token hash, a token ciphertext, or a storage key, because the list read selects only display fields.
- Client leaves stay inside the forms and headers built for them, such as the sign in and sign up forms in `src/components/auth/` and the header in `src/components/app/app-header.tsx`. Data reads and guards stay in server pages and server actions.

## Gotchas

- The reader route at `/r/[token]` (spec 0006) renders the preview workspace for a valid public token and returns the generic not found page for an unknown or malformed token. Legacy links with no stored framing ruling run the check once on first open through `POST /r/[token]/check-link`.
- The upload slot route answers signed out requests with a 401 JSON body and missing storage values with a 503 JSON body. The creation form sends a 401 response to the sign in page with its return target, and shows the storage message when uploads are not set up.
- The new link form reads browser session storage through a mounted gate built on `useSyncExternalStore`. Skipping that gate would read storage during server rendering.
- A sharer who reaches 100 links sees a note that the newest 100 are shown. The server cursor contract exists in `src/lib/links.ts`, but this page renders only the first page in Release 1.

## Related specs

- `docs/specs/0005-sharer-sign-in/index.md` records the screens, guards, upload flow, and the deferred `/r/` reader route.
- `docs/specs/0001-stack-and-architecture.md` records the stack choices behind these routes.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
