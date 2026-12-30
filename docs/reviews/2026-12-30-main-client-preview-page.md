# Review, main, 2026-12-30

**Reviewed by**: DeepSeek V4.1 Flash Free (opencode/deepseek-v4.1-flash-free) (author on Muse Ember 1.1 Free (opencode/muse-ember-1.1-free))
**Scope**: 22 files, uncommitted
**Verdict**: Approve with nits

## Summary

This change is the repair pass on spec 0006 plus the new optional project description. It adds the database check that every published live project carries a framing ruling, removes the checking mode and the old check routes, caps long backfilled titles, deletes the old `/links` routes, adds description storage and display, and fixes the image race so a losing write rereads the row and cleans an unreferenced copied file. The main fixes are sound and well tested. The remaining issues are small: the description has no length cap, the live publish and live draft save paths do not follow the new race pattern that the image paths use, the new description UI has no browser test, and the context guides still describe deleted routes.

## Minor

### 🟡 The description has no length cap anywhere, `src/lib/validation.ts:39`

**Problem**: `optionalDescriptionSchema` accepts any string length, the two form inputs at `src/app/projects/new/new-project-form.tsx:1136` and `src/app/projects/new/new-project-form.tsx:1246` set no `maxLength`, and the new column in `prisma/migrations/20261230130000_add_project_description/migration.sql` has no check. Title and file name both have caps, so this is the one text input that does not.
**Why it matters**: A signed in user can call the server action directly with a very large string. That text is stored in the row and then sent in the HTML of the public preview page for every viewer, so a careless paste or an abusive client can bloat the database and the page payload.
**Suggested fix**: Pick a sensible limit for a short note, add it to the Zod schema and to the form input as `maxLength`, and add a matching `char_length` check to the column so the database keeps the same rule. Add one validation test for a string over the limit.

### 🟡 Live publish and live draft save still report a changed draft after another tab publishes, `src/lib/projects.ts:683`

**Problem**: The image paths now reread the row by project id after a lost guarded update and return `alreadyPublished` when the row is published. The live paths still call `findByClientRequestId` in `publishLiveProjectForUser` at `src/lib/projects.ts:684` and do not reread at all in `saveLiveDraftForUser` at `src/lib/projects.ts:784`. On the finish page the form mints a fresh attempt id on mount, so that lookup misses the draft row and the loser sees the error message instead of `alreadyPublished`.
**Why it matters**: Two tabs finishing the same draft behave differently by tab: the image tab lands on the already published result, while the live tab shows "This draft changed since you opened it. Refresh and try again." The work is safe, but the message sends the user to refresh when the project is already published.
**Suggested fix**: Reuse the same pattern as the image paths: reread the target row with `findProjectRowById`, return `alreadyPublished` when it is now published, and keep the changed draft error only for a row that is still a draft. Add a small integration test for the live race the same way the image race is tested.

### 🟡 The description form field and header text have no test, `src/app/projects/new/new-project-form.tsx:1136`

**Problem**: Integration tests cover storing, loading, and reading a description, and that is good. Nothing covers the browser side: typing a description, keeping it when you switch tabs, sending it on all four actions, and showing it under the title on both preview doors. `docs/specs/0006-client-preview-page/verify.md` also notes that browser e2e was not run in this pass.
**Why it matters**: The form snapshot code was changed in several places for description (entry snapshot, mount snapshot, reset, draft outcome). A small regression there would pass every current test and only show up by hand.
**Suggested fix**: Add one Playwright step that creates a project with a description and checks it appears under the title on the public preview and the owner preview, or add a focused component test for the description state carry. Also add one assertion for the owner preview description in `src/lib/preview-integration.test.ts` while you are there.

### 🟡 Context guides still describe routes this change deleted, `src/app/AGENTS.md:13`

**Problem**: `src/app/AGENTS.md` line 13 still says the check route beside `/r/[token]` runs the legacy check, line 34 still names `POST /r/[token]/check-link`, and lines 14 to 19 still describe the deleted `/links` pages. `src/lib/AGENTS.md` line 19 still says `src/lib/preview.ts` owns the legacy framing check. The spec itself leaves a TODO to run `/sync` after steps 7 to 9, and this change is those steps.
**Why it matters**: These guides steer later work. Right now they point a reader at files and routes that no longer exist and at a check on open that AC-11 removed.
**Suggested fix**: Run `/sync` now or make the small edits yourself so the guides name the project routes, the description field, and the current `src/lib/preview.ts` role.

## Nits

- ⚪ `src/app/projects/new/new-project-form.tsx:968`, the already published copy says "That retry used the same attempt", but this screen now also appears when another tab published the draft or when Save as draft lands on a published row. Consider words that cover both cases.
- ⚪ `src/lib/projects.ts:596`, `discardUnreferencedFinal` checks only the target row. If a staging key was copied for a second project row, deleting the final key could break that row. A quick count of rows pointing at the key before deleting would close that edge case.
- ⚪ `src/lib/projects.ts:935` and `src/lib/projects.ts:1060`, in the catch branch that is not a unique violation, the reread lookup can itself throw and hide the original error. Wrapping the reread or keeping the original error keeps the failure report accurate.
- ⚪ The description `Input` block is copied in both tabs at `src/app/projects/new/new-project-form.tsx:1135` and `src/app/projects/new/new-project-form.tsx:1245`. A small local component would keep the next edit to that field in one place.
- ⚪ Editing `prisma/migrations/20261229120000_project_model_drafts/migration.sql` directly is a deliberate prelaunch call in the spec. Note in the release note that any database that already applied the old file must be reset before `prisma migrate deploy`.

## Strengths

- The race fix is careful. It rereads the row by project id, returns `alreadyPublished` for a published row, deletes the copied final object only when no saved row points at it, keeps the staged object for a safe retry, and uses `deleteQuietly`. The two new integration tests simulate the race through an `onCopy` hook instead of mocking the function.
- The new `Project_published_live_framing_check` closes the storage gap that AC-11 and AC-12 describe, and the integration test proves the database refuses a published live row with no ruling pair.
- Removing the checking mode, the two check routes, and the legacy functions is complete. No dangling imports or callers remain, `derivePreviewMode` is simpler, and its test was updated to match.
- The description is threaded through the schema, validation, all four create and save actions, draft load, both preview doors, and the shared header, with blank text stored as absent. The integration test covers the round trip and the blank case.

## Test coverage

`bun run lint`, `bun run typecheck`, and `bun run test` (140 passed across 11 files) are reported clean. The new tests cover description storage, load, publish, blank to absent, database refusal of a published live row without the ruling pair, and the image publish and image draft save races with cleanup. Mode derivation tests were updated for the three modes.

Gaps: the description form state and header rendering have no test (see Minor above), the keep branch of `discardUnreferencedFinal` (a saved row that points at the new final key) and the non unique error cleanup branch are not exercised, and description on the image actions and the owner preview read is not asserted directly. Browser e2e was not run in this pass.
