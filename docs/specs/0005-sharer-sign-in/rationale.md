# 0005 Rationale

Decision history for spec 0005. The build spec lives in `index.md` beside this file.

## Context

Feature 5 in `docs/scope/scope.md` asks for sharer sign in as the first Release 1 feature, and its done rule ties sign in to creating a first link and seeing that link in your own list. The account, session, account credential, verification, share link, and comment tables from spec 0003 already exist in Postgres, and `src/lib/auth.ts` already turns on email and password sign in with Better Auth. No route handler calls that setup yet and no sign in, create link, or list screen exists, so today nobody can create an account through the app at all.

Passwords and sessions make this feature more sensitive than the project default, which is why the scope row carries the Beta tier and tests. Email sending waits until Release 2, so any flow that must send mail has no transport in Release 1. How a live web page renders for a client is still an open choice for the preview page feature that follows, so link creation here must save a web address without fetching or rendering the page, and no reader route for minted public links belongs to that same later feature. Image bytes live outside the database by the decision in spec 0003, hosting on Vercel was picked in spec 0001, and that hosting path has a small request body limit that a 10 MB image upload through the app server would hit in production while passing locally. The design system from spec 0004 is built, with shared Button and Input parts, tokens in `src/app/globals.css`, and notes in `design.md`, and the landing page still fakes its result instead of carrying a pasted link into the app. No regulated data scope applies beyond ordinary account email addresses and passwords, and no compliance rule shapes the fields.

## Options considered

### Option 1: Wire the installed sign in library, screens, and first links in one feature

Extend the existing Better Auth setup with its route handler, screens, and server functions for creating and listing links in this one feature, uploading image bytes straight to R2, with Zod checks and Vitest plus Playwright tests.

**Pros**:

- Reuses the account tables, library config, and schema already built and verified under specs 0001 and 0003.
- Meets the scope done rule whole, so sign in proves itself by producing a usable link list.
- Password, session, cookie, and origin handling stay in a library built for exactly that job.

**Cons**:

- The largest of the options here, since account screens, link creation, storage upload, and two test runners land together.
- Image upload brings a bucket, credentials, and an orphan file risk that a web link alone would not.

### Option 2: Sign in screens only, links in a later feature

Build account creation, sign in, sign out, and a protected empty home now, and leave link creation and the list to a separate later decision.

**Pros**:

- Smallest build, and the password handling gets its own focused review.
- No storage service is needed yet.

**Cons**:

- A signed in home with nothing in it proves nothing, and the scope done rule for this row stays unmet.
- The landing link flow has nowhere to land, so the kept link promise waits as well.
- A second decision and build cycle repeats setup that this option already paid for.

### Option 3: Hosted sign in service instead of the installed library

Move accounts to an outside identity service and rebuild the user and account rows around its ids and webhooks.

**Pros**:

- Password storage, breach handling, and account recovery tooling run in a specialist service.
- Social sign in and recovery flows arrive with little code.

**Cons**:

- Reverses the spec 0001 stack choice and rewrites tables spec 0003 already built around Better Auth.
- Adds a vendor, its cost, its credentials, and account data leaving your own database on every sign in.

### Option 4: Roll your own account and session code

Write password hashing, sessions, cookies, and checks by hand on the existing tables.

**Pros**:

- No library behavior to learn and no new dependency for accounts.

**Cons**:

- Reinvents the component with the highest breach cost in the app, including timing-safe credential checks, session fixation guards, and cookie rules.
- Every later auth feature pays interest on hand made edges that a maintained library already covers.

## Rationale

The account tables, the generated schema, and the library config from specs 0001 and 0003 already settle the identity shape, so options 3 and 4 would pay to replace or reinvent what is installed and verified, and option 2 would ship an account that can do nothing in a scope row whose done rule demands a created link in a list. The hosting path from spec 0001 caps request bodies well under 10 MB on Vercel, which forces the upload bytes to go straight to R2 with the server confirming the stored object, and the hash only token storage from spec 0003 forces the public link to appear one time at creation, which in turn fixes the `/r/` path that the preview page feature will build under, and this feature deliberately ships no reader route, so copied links stay dead until that feature lands rather than pulling its undecided rendering choice forward. Deferred Release 2 email removes reset and verification from this feature without leaving broken buttons behind.

Three picks you made run against my recommendations, and the spec records them as conscious tradeoffs rather than silent overrides. Sessions last 75 days where the library default of 7 days was my pick, so a forgotten signed in browser stays in longer and sign out becomes the real remedy. The split account layout with hero art was picked over a centered card, so small screens must stack the art without pushing the form down the tab order. Session rows alone were picked over a separate audit table, which works because those rows already record sign in time, expiry, IP address, and browser agent per session, and the capped first page of 100 rows with a cursor contract was picked over paging controls now, since the screen stays simple while the server read stays bounded.
