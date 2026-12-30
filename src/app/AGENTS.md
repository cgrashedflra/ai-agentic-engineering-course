# App routes and screens

## Overview

This folder holds the App Router pages, the route handlers, and the server actions for signed in sharer screens. Server pages guard access and read data before rendering. Small client leaves own the forms, the header session state, and the upload interaction. Project logic itself lives in `src/lib/projects.ts`. See `src/lib/AGENTS.md`.

## Key files

- `src/app/api/auth/[...all]/route.ts` exports GET and POST handlers from `toNextJsHandler(auth.handler)`. All sign in library calls reach the app through this route.
- `src/app/api/projects/upload-url/route.ts` handles POST requests for image upload slots. It checks the session, parses the body with `uploadUrlSchema`, checks the claimed image, returns a 503 response when storage values are missing, and otherwise returns a signed upload address with its staging key and expiry time.
- `src/app/api/projects/upload/route.ts` handles PUT requests for the local driver. It checks the session and the signature, limits the body size, and writes the file under the local storage folder.
- `src/app/api/storage/read/route.ts` serves local preview images for signed read paths when the local driver is active.
- `src/app/r/[token]/page.tsx` renders the preview workspace for a valid public token and returns the generic not found page otherwise. The page passes the project title, optional description, surface facts, and stored ruling to the workspace.
- `src/app/projects/actions.ts` holds the server actions `publishLiveProject`, `saveLiveDraft`, `publishImageProject`, `saveImageDraft`, `deleteDraftProject`, `getProjectShareLink`, and `listMyProjects`. Each action checks the session first, redirects to sign in when no session exists, and then delegates to the matching function in `src/lib/projects.ts` with the session user id.
- `src/app/projects/page.tsx` is the server page for the project list under My projects. It guards with `requireSessionUser`, loads the newest projects for that user, shows `EmptyStateCreate` when the list is empty, and notes the cap when 100 projects are shown.
- `src/app/projects/empty-state.tsx` is a client leaf that invites a sharer with no projects to create a first project.
- `src/app/projects/new/page.tsx` is the server page for project creation. It guards with `requireSessionUser` and renders the client form.
- `src/app/projects/new/new-project-form.tsx` is the client create and finish form with a live preview mode and an image mode. It holds the title, the optional description capped at 500 characters, and one `clientRequestId` per attempt, reads any kept landing address, uploads image bytes directly to the signed address with progress, calls the server actions, and shows the published result or already published state.
- `src/app/projects/[id]/page.tsx` is the server page for the owner preview. It guards with `requireSessionUser`, resolves the owned project, redirects a draft to the finish route, and renders the workspace with the description and Share Link server action.
- `src/app/projects/[id]/finish/page.tsx` is the server page for finishing a draft. It guards with `requireSessionUser`, loads the owned draft including its description, and renders the form with the draft facts.
- `src/app/sign-in/page.tsx` and `src/app/sign-up/page.tsx` are server pages. They read the return target from the request params, validate it, and render the shell from `src/components/auth/auth-shell.tsx` with the matching client form. The sign in page also shows the session ended note when the reason param says so.

## Conventions

- Guard before data. Pages that need a signed in sharer call `requireSessionUser` with the intended path before they read project data. Server actions check the session before they delegate. The owner passed to project functions always comes from the session, never from a form field.
- Guarded pages and account pages set `export const instant = false`. They read session headers or request params, and the current pages all carry that line under the cache settings in `next.config.ts`.
- Return targets arrive as the `redirectTo` param and pass through `validateReturnTarget` in `src/lib/auth-shared.ts` before a form or page uses them. Guards build the sign in address with the validated target plus `reason=session-ended`, and the sign in page shows its note only for that reason.
- A signed out visitor who submits the landing form has the normalized web address kept in browser session storage under `PENDING_PROJECT_STORAGE_KEY` from `src/lib/projects-shared.ts`. Nothing reaches the database at that point. The new project form reads the kept address, fills the live mode for review, and clears the kept value after a publish or draft save succeeds or returns `alreadyPublished`.
- Image mode runs in two steps from the screen. The form asks the upload slot route for a signed address, PUTs the file bytes straight to storage with progress, and then calls `publishImageProject` or `saveImageDraft` with the staging key. A retry after upload reuses the staging key held in form state and the same `clientRequestId`. A fresh attempt gets a fresh id and clears the staging key. On the finish form, an attached image is sent as `expectedImageKey` so a concurrent change loses cleanly.
- The published public link shows in the result state with a copy button. Share Link copies the identical `/r/<token>` URL on both preview doors: the current address on the public preview, and on the owner preview (`/projects/[id]`) the `getProjectShareLink` server action in `src/app/projects/actions.ts`, bound with the project id by the owner page, which checks the session, decrypts the stored token ciphertext server side, hash-checks it, and returns the built link. The owner button never copies the dashboard address. The list page never receives a plain token, a token hash, a token ciphertext, or a storage key, because the list read selects only display fields.
- Client leaves stay inside the forms and headers built for them, such as the sign in and sign up forms in `src/components/auth/` and the header in `src/components/app/app-header.tsx`. Data reads and guards stay in server pages and server actions.

## Gotchas

- The reader route at `/r/[token]` (spec 0006) renders the preview workspace for a valid public token and returns the generic not found page for an unknown or malformed token. Opening a published preview reads the stored ruling and never runs a framing check.
- The upload slot route answers signed out requests with a 401 JSON body and missing storage values with a 503 JSON body. The creation form sends a 401 response to the sign in page with its return target, and shows the storage message when uploads are not set up.
- The new project form reads browser session storage through a mounted gate built on `useSyncExternalStore`. Skipping that gate would read storage during server rendering.
- A sharer who reaches 100 projects sees a note that the newest 100 are shown. The server cursor contract exists in `src/lib/projects.ts`, but this page renders only the first page in Release 1.

## Related specs

- `docs/specs/0006-client-preview-page/index.md` records the project routes, optional description, stored framing ruling, and preview workspace.
- `docs/specs/0005-sharer-sign-in/index.md` records the screens, guards, and upload flow.
- `docs/specs/0001-stack-and-architecture.md` records the stack choices behind these routes.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
