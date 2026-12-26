# Shared UI parts

## Overview

You build new product screens on the parts in this folder. FigCraft holds the design source of truth. Code follows the verified FigCraft values mirrored in `src/app/globals.css` and recorded in `design.md`.

## Key files

- `src/components/ui/button.tsx` owns Button, with primary, secondary, tertiary, destructive, and icon variants. The icon variant requires an `aria-label` value in its prop types, and the loading state blocks interaction.
- `src/components/ui/input.tsx` owns Input, with url and comment variants. The label is required, the error text links to the field, and the hint links to the field when present.
- `src/components/ui/badge.tsx` owns Badge. Status shows a word, a dot, and a count when a count is passed. The status values are `open`, `in-review`, and `resolved`.
- `src/components/ui/avatar.tsx` owns Avatar and the `avatarInitials` helper used when no image source is passed.
- `src/components/ui/icons.tsx` owns the custom `svg` icons for these parts. One base sets stroke width 2 with round caps and round joins, and hides each icon from assistive technology.
- `src/components/ui/index.ts` exports the parts, the icon components, and their prop types for consumers.

## Conventions

- Start a value change in FigCraft, then mirror the new value into `src/app/globals.css` and `design.md`. Code values never diverge from the verified FigCraft values.
- Use token utilities for colour, spacing, type, radii, and shadows. The token names live in `@theme inline` in `src/app/globals.css`.
- Interactive parts show the plum ink focus outline on keyboard focus, with width 3 and offset 2.
- Hit areas measure at least 44px in these parts, as drawn. Button heights come from the drawn values in this folder.
- Essential product copy uses Plus Jakarta Sans at 16px and up. Handwritten and display faces never carry essential UI copy.
- Status is never shown by colour alone. Badge pairs its word with its dot, and with its count where a count exists.
- Icon only controls carry an accessible name. Button enforces this for the icon variant in its types, and Input gives its send control a label through `sendLabel`.
- Do not add shadcn/ui, Radix UI, or an icon library dependency for these parts. A library may enter only when a consuming feature needs complex behaviour by name, and then it is restyled in full to match FigCraft.
- Landing keeps its current structure and its own inline patterns in `src/components/landing/`. A later pass may move landing onto these parts. Do not move landing as a side effect of work here.
- `Feedback/Pin` and `Card/Feedback` hold no code yet. They stay unmapped in `figcraft.connect.json` until the preview surface is settled.
- The link from each FigCraft main to its code part lives in `figcraft.connect.json` at the repo root, with import paths for consumers.

## Gotchas

- While Button is loading, a click does nothing, keyboard focus skips the button, and the part reports busy state to assistive technology. Consumers pass `loadingLabel` when the drawn loading words should replace the button words.
- Input sets invalid state and links its error text to the field when an error is passed. The error text also reads in the error colour token that passes contrast checks.
- Avatar hides itself from assistive technology when consumers pass the decorative flag, and otherwise gives its image the person name as its text alternative.

## Related specs

- `docs/specs/0004-design-system-and-ui-foundation/index.md` records the rules for these parts.
- `design.md` records the token values and the FigCraft mapping.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
