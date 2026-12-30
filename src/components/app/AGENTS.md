# App chrome and manual image upload

## Overview

This folder holds the signed in app header, the shared account menu controls, and the manual image upload control used by the link list and the preview page.

## Key files

| File                                         | Owns                                                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/components/app/app-header.tsx`          | App header for signed in pages, with active state for My links and Create link                       |
| `src/components/app/profile-controls.tsx`    | Disabled bell plus the working account menu shared by the landing and app headers                    |
| `src/components/app/manual-image-upload.tsx` | Add image and Replace image control that uploads to staging, then confirms through the server action |

## Conventions

1. The preview page does not use these controls yet. It builds its own header with a disabled avatar and no menu.
2. Manual upload reuse stops at existing links. Link creation still has its own upload path inside the new link form, since no link id exists until confirm runs.

## Related specs

1. `docs/specs/0006-client-preview-page/index.md` records the preview top bar and manual image rules. Its top bar and version wording no longer match this folder, so treat the architect revision as the place to settle them.

_Drafted by /audit from the repo, worth a quick human pass._
