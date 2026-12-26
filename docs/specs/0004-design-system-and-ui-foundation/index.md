# 0004. Design system and UI foundation

**Date**: 2026-12-26
**Status**: Accepted

## Summary

You keep the FigCraft design system as the single source of truth and recreate its core parts in code from its exact tokens and drawings. This feature first updates the FigCraft file where values were inferred or fail accessibility checks, then mirrors the full token set into code and builds shared Button, Input, Badge, and Avatar parts. The landing page stays as built, with only its brand button word color changed, and product screens grow on the new parts from the next features onward.

## Requirements

**User stories**:

- As a maintainer building sharer sign in, the client preview, and pin comments, I want shared base parts and tokens drawn from FigCraft so that every screen feels like one product.
- As a person using a keyboard, I want a clearly visible focus outline on every control so that I always know where I stand.
- As a designer using FigCraft, I want the design file verified and accessibly sound so that it stays the single source of truth for code.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: The FigCraft file is updated before code work copies its values. Every inferred value used by a shipped part is verified or replaced in the file, and the three contrast rulings land in the file: plum ink words on brand fills, a darker Open status word color that passes AA at badge size on its tint, and a darker muted token that passes AA for small words on canvas and on white. No inferred mark remains on any value code copies. Pattern B's inferred invite-by-email note is out of scope for this feature and is logged as deferred in the FigCraft review notes rather than copied.

- **AC-2**: `src/app/globals.css` mirrors the updated FigCraft tokens in full as Tailwind theme tokens: all color groups from section 02, every type style from section 03 with size and line height, the eight spacing steps from section 04, the radius steps from section 05, and the elevation shadow levels from section 05. Existing CSS variable names stay, new tokens are added for values code lacks today, and a mapping from FigCraft token names to CSS variables is recorded in the spec or in `design.md`.
- **AC-3**: Shared parts exist in `src/components/ui` for the core FigCraft mains: `Button/Primary`, `Button/Secondary`, `Button/Icon`, `Button/Destructive`, `Input/URL`, `Input/Comment`, `Badge/Status` with its three variants, and `Avatar/Default`. Code part names drop the FigCraft prefix. `Feedback/Pin` and `Card/Feedback` hold no code in this feature.
- **AC-4**: Each shipped part carries the states FigCraft draws for it in section 06: Button in Default, Hover, Pressed, Disabled, and Loading looks, Input in Default, Focus, Error, and Disabled looks, with Loading as the drawn label change that also blocks interaction, and Error with its message linked to the field.
- **AC-5**: Parts meet WCAG AA in use. Every interactive part shows a 3px plum ink outline with 2px offset on keyboard focus, hit areas measure at least 44px with buttons 48px to 58px tall as drawn, icon only buttons carry an accessible name, status is never shown by color alone since Badge pairs a dot or tint with a word and a count where a count exists, handwritten and display faces never carry essential UI copy, and essential product copy uses Plus Jakarta Sans Body styles at 16px and up, with Caption limited to the drawn helper and meta uses.
- **AC-6**: Contrast rulings hold in code tokens and meet WCAG AA numeric thresholds (at least 4.5:1 for normal/small text and badge copy; at least 3:1 for large text, borders, and UI indicators where applicable). Words on brand orange and brand amber fills use plum ink, the darker Open word color passes AA at badge size on the Open tint, the darker muted token passes AA for small words on canvas and on white, and the inverse text token is used only on fills where its pairing passes AA.
- **AC-7**: The landing page is not moved onto the new base parts and keeps its current structure and inline patterns. Its only change in this feature is brand button word color, set to plum ink on the orange Start Review button and the amber Start Free button. Token value changes from AC-2 and AC-6 flow through by token use alone.
- **AC-8**: Breakpoints, motion, and icons follow the settled rules. No custom breakpoint tokens are added, and Tailwind default breakpoints stay. Motion is limited to short hover and focus color transitions that honour reduced motion settings. Brand and feature glyphs live in one custom SVG icon module following section 08 stroke rules, and no icon library dependency is added in this feature.
- **AC-9**: After the parts are built, the FigCraft component mapping is exported to `figcraft.connect.json`, so each shipped FigCraft main links to its code part. A mapping check then shows only the deferred `Feedback/Pin` and `Card/Feedback` mains still unmapped.
- **AC-10**: `bun run lint`, `bun run format:check`, and `bun run typecheck` pass clean, as the project commands in `AGENTS.md` define them. A lightweight automated check (component/accessibility assertions where the repo test runner supports them) and a deterministic visual/contrast capture on the temporary dev route confirm rendered states and focus outlines before sign-off.
- **AC-11**: Boundaries hold. No sign in, preview, or pin comment screens are built, no dark mode tokens are added, and no shadcn/ui, Radix UI, or icon library dependency enters `package.json` for these core parts. `design.md` is updated so its color values, focus treatment, part list, and token mapping match the updated FigCraft file and this spec.

## Decision

**Chosen option**: Option 1: Fix FigCraft, mirror tokens, build core parts alongside landing.

FigCraft is the single source of truth for all UI components, visual styles, and interaction patterns. This feature verifies FigCraft and applies the measured contrast rulings there first, mirrors the full token set into code, and recreates the core parts in `src/components/ui` with exact FigCraft typography, colors, spacing, sizing, borders, radii, shadows, states, and responsive behavior at Tailwind default breakpoints. Libraries such as shadcn/ui, Radix UI, or an icon library enter only when a complex behavior genuinely needs one, and then they are restyled in full to match FigCraft.

Calls settled here by recommendation, with the runner up noted: existing CSS variable names in `globals.css` stay and new tokens join them under a recorded mapping, since renaming all variables would churn landing classes for no gain. The tertiary text button drawn in section 06 ships as a Button variant, since omitting it would leave a drawn look with no code home. No icon library installs in this feature, since custom glyphs cover the shipped parts and a library can arrive with the first generic icon that needs it. Button width stays fluid by content with FigCraft height and padding, since a frozen source width would break at small widths. The inverse token is restricted to fills where its pairing passes AA, since white on brand orange fails.

## Feature design

**Data model sketch**: Not applicable. This feature persists nothing, adds no entities, and changes no schema. Token values live in `src/app/globals.css`, part props live in TypeScript types in `src/components/ui`, and design facts live in the FigCraft file.

**State transitions** (if applicable): Button moves through Default, Hover, Pressed, Disabled, and Loading looks as drawn in section 06, with Loading blocking interaction. Input moves through Default, Focus, Error, and Disabled looks, with Error showing its linked message. Badge displays one of Open, In Review, or Resolved, passed in as a prop. State changes themselves belong to consuming features, not to these parts.

**API surface**:

| Part   | FigCraft main                                              | Key inputs                                         | Key outputs                                         | Notes                                                                                                     |
| ------ | ---------------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Button | `Button/Primary`, `Button/Secondary`, `Button/Destructive` | variant, label content, disabled, loading          | native button element with FigCraft look and states | Words in plum ink on brand fills. Icon variant requires an accessible name.                               |
| Button | `Button/Icon`                                              | icon glyph, accessible name, disabled              | native button element, 48px square as drawn         | Label from text or tooltip pattern per section 08.                                                        |
| Button | tertiary specimen in section 06                            | label content, disabled                            | text button look                                    | Ships as a Button variant.                                                                                |
| Input  | `Input/URL`, `Input/Comment`                               | label, placeholder, value, error message, disabled | native input with linked error text                 | Label visible or screen reader only as drawn. Error text in Caption under the field, linked to the field. |
| Badge  | `Badge/Status`                                             | status, optional count                             | tinted badge with dot, word, and count              | Word and tint pair comes from the section 02 workflow map.                                                |
| Avatar | `Avatar/Default`                                           | image source, name text, size as drawn             | circular image with ring treatment as drawn         | Decorative use stays hidden from assistive technology by the consumer.                                    |

**Value sourcing**:

| Action                  | Value produced / displayed                                     | Source                                                                           |
| ----------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Update FigCraft file    | Verified values replacing every inferred mark on shipped parts | FigCraft sections 02 to 06 drawings, verified in the file                        |
| Update FigCraft file    | Plum ink button words, darker Open word, darker muted token    | This spec rulings, applied in the file so pairs pass AA                          |
| Mirror tokens           | Color, type size, spacing, radius, and shadow token values     | Updated FigCraft sections 02 to 05 styles and scales                             |
| Build Button parts      | Size, padding, radius, colors, and state looks                 | FigCraft section 06 mains, state specimens, and padding demos in section 04      |
| Build Input parts       | Field size, pill radius, placeholder, focus and error looks    | FigCraft section 06 mains and state specimens, plus the landing form pattern     |
| Build Badge parts       | Tint, word color, dot, word, and count pairing                 | FigCraft section 02 workflow group as updated, and section 06 variant set        |
| Build Avatar part       | Circle crop, ring, and sizes                                   | FigCraft section 06 main and landing avatar cluster treatment                    |
| Apply focus treatment   | 3px plum ink outline with 2px offset on every interactive part | This spec ruling, recorded in the FigCraft focus note during the update step     |
| Set responsive behavior | Stacking and sizing at small, medium, and large widths         | Tailwind default breakpoints, with landing small width patterns in `design.md`   |
| Draw custom icons       | Brand glyphs with 2px stroke and round caps                    | FigCraft section 08 rules and landing inline glyphs in `src/components/landing/` |
| Fix landing buttons     | Plum ink words on Start Review and Start Free                  | This spec ruling applied to landing button classes only                          |
| Export mapping          | Link from each FigCraft main to its code part                  | FigCraft mapping export after parts exist                                        |

**Key invariants**:

- One primary action per view, one pastel per feature area, and no new colors, gradients, or effects beyond the token set, per FigCraft section 09.
- Status is shown with a word and a count where a count exists, never by color alone, and Open, In Review, and Resolved keep one consistent color map.
- Radii and spacing come from token steps only, shadows use the drawn elevation levels with Flat as the default, and arbitrary pixel values stay out of the new parts.
- Handwritten and display faces never carry essential UI copy, and essential product copy uses Plus Jakarta Sans at 16px and up.
- Guests are never gated behind accounts by these parts, per FigCraft section 09 usage rules.
- Code tokens never diverge from the updated FigCraft file. A value change starts in FigCraft, then mirrors into `globals.css` and `design.md`.

**Security model**: No authentication, authorization, data access, or regulated data is involved. The compliance scope is the accessibility target from `docs/scope/scope.md`, WCAG AA, covered by AC-5 and AC-6.

**Configuration required**: None. No new environment variables, credentials, or services are introduced.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):

- Happy path: render each shipped part through a temporary dev route or existing surface during the build, tab to every control, and confirm the plum ink focus outline shows on canvas, white, pastel, and brand fill backgrounds, verifies **AC-5**
- Failure case: submit an Input in its Error look and confirm the error message is linked to the field and reads in the darker passing color, verifies **AC-4**, **AC-6**
- Failure case: set a Button to Loading and confirm interaction is blocked and the drawn loading label shows, verifies **AC-4**
- Contrast check: compute each shipped text pair from tokens, including plum ink on orange and amber, darker Open word on its tint, and darker muted words on canvas and white, verifies **AC-6**
- Boundary check: confirm `Feedback/Pin` and `Card/Feedback` have no code, no dark tokens exist, and `package.json` gains no UI library dependency, verifies **AC-11**

## Build plan

Skateboard ordering: truth first, then the token foundation every part needs, then the parts in the order later features will consume them, then the small landing touch and the design link. Screens stay out, so the usable whole here is a verified design file plus a token set plus reusable parts.

1. Update the FigCraft file: verify or replace every inferred value on shipped parts, apply plum ink button words, the darker Open word color, the darker muted token, and the 3px plum ink focus note, satisfies **AC-1**, **AC-6**
2. Mirror the full token set into `src/app/globals.css` as Tailwind theme tokens under existing variable names plus new tokens, record the FigCraft name mapping, and update `design.md` values and notes to match, satisfies **AC-2**, **AC-6**, **AC-11**
3. Build the custom SVG icon module for brand glyphs following section 08 stroke rules, satisfies **AC-8**
4. Build the Button parts in `src/components/ui` with all drawn states, fluid width by content, FigCraft height and padding, and plum ink words on brand fills, satisfies **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-8**
5. Build the Input parts in `src/components/ui` with label, linked error message, and all drawn states, satisfies **AC-3**, **AC-4**, **AC-5**
6. Build the Badge and Avatar parts in `src/components/ui` with the three status variants and passing word tints, satisfies **AC-3**, **AC-4**, **AC-5**, **AC-6**
7. Change landing brand button word colors to plum ink only, with no move onto base parts, satisfies **AC-7**
8. Export the FigCraft component mapping to `figcraft.connect.json` and confirm only the deferred mains remain unmapped, satisfies **AC-9**
9. Run lint, format check, typecheck, and the lightweight automated and visual/contrast checks from AC-10, and confirm the boundary rules on files and dependencies, satisfies **AC-10**, **AC-11**

## Consequences

**Positive**:

- One verified source drives design and code, so later features stop debating button, input, and badge looks.
- Known AA failures in the drawn file are fixed at the source, in token values every screen inherits.
- The landing page keeps its proven build while product screens gain reusable parts from Feature 5 onward.

**Negative / tradeoffs**:

- The FigCraft update step gates all code work, and it needs tool access plus reviewer time on values that were inferred.
- Landing inline focus strings and the new part focus treatment coexist until a later landing pass, which is visible duplication.
- Core parts ship before their first consuming screen, so prop shapes may need small adjustments in Feature 5.

**Neutral**:

- Spec 0001 named shadcn/ui as the primitive choice. This spec narrows that choice to selective use for complex behavior, restyled in full. Spec 0001 stays Accepted for its other decisions, and the narrower rule governs parts from here on.
- Token values for muted text and Open status words shift a step darker than the current drawings and code, a small visual change on landing helpers and status chips.

## Follow-up

- [ ] Build `Feedback/Pin` and `Card/Feedback` in the preview and pin comment features, once the preview surface is settled in Feature 6.
- [ ] Move landing parts onto the shared base parts in a later pass, retiring the inline focus strings and glyphs in `src/components/landing/`.
- [ ] Record the narrowed primitive rule from this spec in `AGENTS.md` and spec 0001 wording through `/sync` once this feature ships.
- [ ] Add a selective primitive, such as a dialog or menu part restyled to FigCraft, only when a consuming feature first needs that behavior by name.

## Migration plan

**Strategy**: strangler. New tokens and parts land alongside the landing page, which keeps its current build apart from button word color. No data moves and no screen rewires in this feature.

**Phases**:

1. Update the FigCraft file and mirror tokens, which flows into landing only through existing token use.
2. Build core parts beside landing and export the design mapping, with consuming screens arriving in later features.

**Rollback**: revert the token and landing commits, since parts are additive and nothing depends on them yet. FigCraft file changes revert through the FigCraft undo history or a saved copy taken before the update step.

**Risks**: a FigCraft update made without saving a prior copy makes the inferred starting values hard to recover. Take a file copy or export before the update step.
