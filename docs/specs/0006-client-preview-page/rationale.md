# 0006 rationale: Client preview page

## Context

> Premise note: This revision bundles a full model rename, a field fold, a new draft state, signed in path moves, a creation flow rework, and an owner preview door into one update. That is a wide cut, and a wide cut is how migrations break copied links and strand rows. It proceeds because the engineer picked the widest rename after the tradeoff was stated, and the scope is bounded in one way that matters: the preview workspace itself, its layout, and its pin behavior do not change. Only creation, drafts, the list, entry points, and mode derivation move. If this bundle grows, split the remaining spec 0006 edits into their own slices instead of widening this one.

The first build of this spec shipped a preview workspace at `/r/[token]` plus a creation flow around it. Web links were checked once at creation. A site that could not be framed moved the creator into a separate manual image panel inside the creation flow, or the creator skipped and shared a link with no image. Skipped links then showed an Image needed badge and an Add image button in the signed in list, and the same upload control appeared on the preview page. After using the built app, the engineer rejected that repair flow. The upload tab sits on the same creation page, so a failed check should state its reason and let the creator switch tabs by hand or save a draft, and the list should stop carrying a repair state and button.

Three more forces arrived with that rejection. First, there is only one preview page, for clients by copied link and for the creator while signed in, and its layout needs no edits. Second, the surface is chosen at the start and only at the start. A live preview project gets a live framed page. An image project gets an uploaded image, and its optional link is a visit address only, with nothing to do with live preview. There is no later addition to a published project in this revision. Third, anything before publishing can be a draft, from a bare title to a fully filled project that simply has not been published, and a draft is not sharable.

The stored shape behind the first build made those forces awkward. ShareLink forced every record into a live page kind or an image kind. Image facts lived in two groups, one for image kind rows and one manual group allowed only on failed live rows. Title was optional even though every screen treats it as the project name. A creator opening a card from the list also had no door to the preview, because the list stores only a hash (a one way scrambled form) of the public token and can never rebuild the copied link.

If this revision waits, pin writing will build on the rejected panel and list repair flow, and the next features will keep translating between link kinds, manual images, and projects. The migration risk is real but bounded: this app is prelaunch, token hashes do not change during the rename, and a backup plus the prior build is the rollback.

## Options considered

### Option 1: Fix words and the reason only

Keep ShareLink, the target kinds, the manual image panel, the skip path, and the list badge and button. Add a plain reason sentence to the panel and rename screens to projects.

**Pros**:

- Smallest diff and no migration.
- The creation check and preview modes already work this way.

**Cons**:

- Keeps the exact flow the engineer used and rejected, with a panel duplicating the image tab and a repair step living in the list.
- Keeps two image field groups and the false ruling meaning that an image is owed.
- Leaves title optional and leaves drafts without a home, so a failed check still forces publish or skip choices.

### Option 2: Rename words and signed in paths, keep the stored model

Screens say project and signed in paths move to projects, while ShareLink, target kinds, and manual image fields stay in storage under a mapping the code translates at every read.

**Pros**:

- No schema migration and no rename risk for stored rows.
- Screen words match what the engineer wants to call these records.

**Cons**:

- Two vocabularies live forever in code, queries, and tests, and every later feature must learn the mapping.
- The stored kind split still fights the two surface rule, because an image project with a visit link has no honest kind value.
- Manual image fields still exist only to serve failed live rows, even after the panel that created them is gone.

### Option 3: Replace directly with the project model

Rename ShareLink to Project in storage and signed in paths in one migration. Fold manual image facts into the one image group. Drop target kinds. Make title required. Add a Draft and Published status with the token hash set only at publishing. Publish live projects only through a passing check and image projects only through a verified upload with an optional unchecked visit link. Add general draft saving, a finish form, clickable list cards, and an owner preview door reusing the one workspace.

**Pros**:

- Every layer says project and means the same record, with one image group and a surface derived from the image group presence.
- The creation flow becomes the two tabs the engineer described, with the reason stated at the failed check and a hand switch to the image tab.
- Drafts model real unfinished work in any field mix and cannot be shared by accident.
- Later addition disappears, and with it the published manual upload actions and the list repair state.

**Cons**:

- The widest cut: one migration renames the table and pointer, backfills titles and statuses, and folds fields, with code that cannot compile against the old schema.
- Spec 0003 and spec 0005 go stale until their own revision slices catch up.
- A creator mistake at publishing has no in app fix in this feature, by the engineer decision that surfaces are chosen at the start only.

## Rationale

The controlling force is the creation moment. The surface is picked there, either a live preview that must pass the guarded check or an image with an optional visit link, and nothing about the surface changes after publishing. That single force removes the manual panel, the skip path, the list badge and button, and both later upload entry points, because all of them existed to repair a surface decision after the fact. A general draft status follows from the same force: anything saved before publishing is unfinished work, so drafts may hold a bare title, a checked link that passed, a link that failed with its reason, an uploaded image, or any mix, and the finish form reports each side as not filled, not checked, ready, or cannot show.

The direct replacement beats the mapping option because the kind split and the second image group are the root of the rejected flow, not surface paint. Keeping them under project words would preserve the awkward states that produced the panel and the list repair button. A strangler migration (building the new alongside the old and cutting over gradually) was weighed and set aside for this revision: the app is prelaunch, there are no external clients of the signed in paths, copied public links survive by unchanged token hashes, and running two vocabularies would extend the confusion the revision exists to end. The one migration with a backup rollback is the smaller total risk.

Reason codes are stored rather than spoken once because the finish form must repeat the cause days later, and a draft can sit unpublished across sessions. The code list stays small and plain, and blocked address words never reveal why an address was blocked. The owner preview door takes the same stance toward secrets as the list: the plain public token is never stored. Its SHA256 hash stays the only verification value, matched exactly as before when a visitor presents a token. Beside the hash, publishing stores an AES-256-GCM ciphertext of the token under a server only key, so the owner preview share action can decrypt server side, hash-check the result, and return the identical public URL the client copies from the public preview address. The key and ciphertext never reach a client or a log. Rows published before ciphertext storage hold no ciphertext, so their first owner share retrieval mints a replacement token once and older copies of that link stop working; that one-time cost is what lets every project, old or new, share from the dashboard without storing the plain token.

Calls settled by recommendation, beyond those in Decision: the mock legacy projects were dropped rather than carried forward, so every published live project carries the ruling pair from its publish action and opening its preview runs no check, while a stored false pair still shows cannot show words with generic words when no reason was stored; the image tab visit link gets no framing check, since no surface depends on it; old signed in paths are removed rather than redirected, since the app is prelaunch; an optional description gives the preview header a short note under the title; a losing image publish or image draft save rereads the row by project id, reports `alreadyPublished` when another tab published it, removes an unreferenced copied final object, and keeps the staged object for retry; and republishing guards reuse the existing attempt id rules so a lost response never mints a second token or a second row.
