# 0004 rationale

_Decision history split from spec 0004 by /develop when verify.md was saved. The build spec lives in index.md beside this file._

## Context

> ⚠️ Premise note: Copying FigCraft exactly as drawn would ship known WCAG AA failures, because white words on brand orange measure 2.9 to 1 and white on amber measures near 1.9 to 1. The right framing is a verified FigCraft file first, with measured contrast rulings applied in the file, then code built from that updated file.

Scope feature 4 in `docs/scope/scope.md` asks for the visual language, layout, and base parts so the preview page and the link list feel like one product, with keyboard use and focus handled from the start. Its done rule is that `design.md` covers type, color, spacing, and components, and that base parts handle focus and keyboard use at WCAG AA level. The build approach is Skateboard, meaning the thinnest usable whole ships first and grows release by release, so this feature delivers tokens and core parts now and leaves product patterns to the features that need them.

A full system already exists and was verified by reading the FigCraft file named `review it`, current page data, and styles. The file holds nine sections on its design system page, from Brand foundation through Usage Guidelines, covering brand colors, background and text colors, pastel colors, functional colors, workflow status tints, a full type style list, an eight step spacing scale on a 4px base, radius and elevation scales, a component library, product patterns, icon rules, and usage rules with computed contrast numbers. It holds ten named component mains: `Button/Primary`, `Button/Secondary`, `Button/Icon`, `Button/Destructive`, `Input/URL`, `Input/Comment`, `Card/Feedback`, `Badge/Status` with Open, In Review, and Resolved variants, `Feedback/Pin`, and `Avatar/Default`. A component mapping check shows all ten unmapped to code. The file stores no variables and no breakpoint behavior, although section 04 shows frame widths of 375, 768, and desktop. Several values carry an inferred circle mark, including the primary hover color, the elevated surface, the focus ring note, small and extra large radius, the pressed button state, `Input/Comment`, `Button/Destructive`, and invite by email in pattern B.

Code today holds part of that system. `design.md` records the homepage build, colors, type voices, spacing, radius, and shadow from the desktop frame. `src/app/globals.css` holds color tokens and four font families, loaded in `src/app/layout.tsx`, with Tailwind CSS v4 theme tokens in `@theme inline`. Landing parts in `src/components/landing/` hold inline SVG glyphs and repeated focus class strings, with raw pixel sizes written per part. No spacing tokens, radius tokens, or type size tokens exist, and no shared base parts exist under a ui folder. Spec 0001 chose shadcn/ui for accessible primitives, yet that library is not installed, and the engineer ruled here that FigCraft owns design decisions while libraries serve only as tools for complex behavior, restyled in full.

Three measured contrast faults sit inside verified FigCraft values. White words on brand orange measure 2.9 to 1, white on amber near 1.9 to 1, and both miss WCAG AA for normal button words, while deep plum ink on orange measures 6.0 to 1 and on amber 8.9 to 1. Open status words on the Open tint measure 3.6 to 1, which passes only for large bold words while badge words sit small. Muted grey on warm canvas measures 4.4 to 1, just under AA for small words, while muted on white passes. The FigCraft focus note calls for a 2px orange ring with 2px offset, marked inferred, and orange on cream canvas measures only 2.7 to 1, while landing code uses a stronger 3px brand outline.

If this decision waits, Features 5, 6, and 7 will each invent button, input, and badge styles, and the corrections will land as hurried restyles after screens depend on them. Pin and feedback patterns depend on the preview surface, which Feature 6 has not settled, so copying those parts now risks building on an undecided surface. No regulated data scope applies, and the accessibility commitment is the scope target of WCAG AA.

## Options considered

### Option 1: Fix FigCraft, mirror tokens, build core parts alongside landing

Update the FigCraft file first, mirror the full token set into `globals.css`, and hand build the eight core mains in `src/components/ui` from the exact FigCraft specifications, with libraries allowed later only for complex behavior such as dialogs and menus, restyled in full. Landing stays as built apart from button word color, and Pin plus Feedback Card wait for their features. This is a fix in place of the tokens plus a strangler pattern (build the new alongside the old, retire the old later) for screens.

**Pros**:

- FigCraft stays a true single source of truth, since contrast rulings and verified values land in the file before code copies them.
- Later features inherit tested looking states, focus handling, and badge pairs instead of inventing their own.
- No new dependency is needed for parts that plain React and Tailwind can carry, keeping the feature thin under Skateboard.

**Cons**:

- The FigCraft update step needs FigCraft tooling or designer time before code starts, adding lead time.
- Landing keeps its inline styles, so two patterns coexist until a later pass moves landing onto the new parts.
- Built parts sit unused by product screens until Feature 5, so their prop shapes carry some guess risk.

### Option 2: Adopt shadcn/ui as the base, as spec 0001 named

Install shadcn/ui now and restyle its Button, Input, and Badge parts with FigCraft tokens, as spec 0001 originally chose for accessible primitives.

**Pros**:

- Complex behavior such as dialogs and menus arrives with tested keyboard handling built in.
- A familiar file home and naming pattern comes with the library.

**Cons**:

- Default component looks fight the FigCraft language, so fidelity work happens against the library grain on every part.
- A dependency lands before any core part needs its behavior, against the minimal dependency ruling for this feature.

### Option 3: Build all ten FigCraft components now

Mirror tokens and build every main in section 06 in code now, including `Feedback/Pin` and `Card/Feedback`, exactly as drawn.

**Pros**:

- The code mirror of the design file is complete in one pass, with nothing left unmapped.

**Cons**:

- Pin appearance depends on the preview surface, which Feature 6 has not settled, so that part likely gets rebuilt.
- The feature grows past the thinnest usable whole, delaying the parts Features 5 and 6 actually need first.

### Option 4: Tokens and notes only, defer base parts

Update FigCraft and tokens, extend `design.md`, and leave shared parts to later features.

**Pros**:

- Smallest possible step, with tokens ready whenever parts arrive.

**Cons**:

- Features 5, 6, and 7 each invent button and input styles in the meantime, repeating focus strings and raw pixel sizes.
- The scope done rule for this feature asks for base parts that handle focus and keyboard use, so the feature would stay open.

## Rationale

Fidelity and accessibility pull in opposite directions inside the current file, and updating FigCraft first resolves the tension in the one place the engineer works from. Once the file holds verified values and passing pairs, code copies gain a source that never needs quiet deviation, which protects every later feature that reads the same file. Building core parts alongside landing, rather than moving landing now, matches the strangler instinct: the landing page already matches its frame and carries live focus handling, so reworking it would spend the feature budget on proven surface while sign in and preview screens wait for parts. Deferring Pin and Feedback Card follows the same logic, since their surface is undecided until Feature 6 and Skateboard keeps the first usable whole thin. Hand building the core set, with libraries reserved for complex behavior, honours the ruling that implementation tools reproduce FigCraft decisions efficiently without importing a second design language, and it narrows spec 0001 openly instead of drifting from it.
