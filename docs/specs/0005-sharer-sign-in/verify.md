# Verify: sharer sign in · spec 0005 · updated 2026-12-26

_Steps derived from spec 0005 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

- [x] Visit `/sign-up`, create an account with a mixed case email and a valid password → you land on `/links` signed in, the header shows your derived name, and the stored email is lower case → AC-1
- [x] Sign out from the header, then reload any page → the header shows Sign In and Start Free again → AC-3
- [x] Sign in with the right password → you land on `/links`; try a wrong password and an unknown email → both show the same message, That email or password is not correct, tied to the password field → AC-2
- [x] Signed out, visit `/links/new` → you land on `/sign-in` with the session ended note; sign in → you return to `/links/new` → AC-6
- [x] Signed out, paste `example.com/pricing` on the home page and submit → you go through sign in and arrive at `/links/new` with the address filled in and a suggested title ready to review; leave early in a new tab → nothing was saved → AC-5
- [x] As a tampered return target, open `/sign-in?redirectTo=https://evil.example/links` and sign in → you land on `/links`, never off the app → AC-6
- [x] Create a web link with no scheme and no title → the saved address gains `https://`, the title comes from the host name without `www.`, and the public link shows one time with copy help and the note that it works once the preview page ships → AC-7, AC-10
- [x] Paste a title of 121 characters and a `ftp://` address → the server rejects both with field messages even if you bypass the browser → AC-7, AC-11
- [x] Retry one lost creation response on purpose with the same attempt (fresh forms get a fresh attempt) → you get the already created message, exactly one row, and no second public link for either the web path or the image path → AC-7, AC-8, AC-10
- [x] Create an image link from a PNG → the row takes its size, type, width, and height from the stored bytes, the staged object is gone, and the final key carries the link; claim PNG bytes with other content, or grow the file past 10 MB → no row is saved and retry is offered → AC-8
- [x] Open `/links` → only your links, newest first, each with its title, a kind label in words (Live page or Image), its target in words, and its creation date; no public link, hash, or storage key appears; a second sharer never sees your rows → AC-9
- [x] Reload the list after creating a link → the plain public link never appears again → AC-10
- [x] Create a second account with a case variant of the first email → it is refused as a duplicate; sign in with the upper case variant → it reaches the one account → AC-1, AC-2, AC-11
- [x] Tab through sign in, create link, and list screens with a keyboard only → focus is visible on every control, errors are announced and tied to their fields, and loading states block repeat submits → AC-12

## Commands

- [x] `bun run test` → all unit and integration tests pass → AC-13
- [x] `bun run test:e2e` → all browser journeys pass, including the image journey against test storage → AC-13
- [x] `bun run lint` → clean → AC-13
- [x] `bun run format:check` → clean → AC-13
- [x] `bun run typecheck` → clean → AC-13
- [x] `bun run build` → clean, with `/r/` returning not found until the preview page feature ships → AC-10

## Acceptance criteria coverage

- AC-1 covered by sign up, case variant duplicate, and sign in steps · AC-2 covered by generic failure and case variant steps · AC-3 covered by sign out step · AC-4 covered by a check that your session survives a restart and ends at sign out, plus the config test pinning 75 days and 24 hour refresh · AC-5 covered by the landing kept link step · AC-6 covered by the redirect, return, and tampered target steps · AC-7 covered by web creation, title, address, and retry steps · AC-8 covered by image creation, tampered upload, and retry steps · AC-9 covered by the list step · AC-10 covered by show once, reload, and build steps · AC-11 covered by server rejection, duplicate, and generic failure steps · AC-12 covered by the keyboard step · AC-13 covered by the command steps
