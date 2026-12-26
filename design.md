# Review It design notes

Source: FigCraft file `review it`, frame `Review It – Desktop` (1536 by 1024), plus the `Review It — Design System` page in the same file. Token values live in `src/app/globals.css`. Font loading lives in `src/app/layout.tsx`. The design file was verified and updated under spec 0004 before code copied its values, with a backup copy saved beside the file as `review it.backup-before-spec0004-2026-12-26.figcraft`. Component links between FigCraft mains and code parts live in `figcraft.connect.json`.

## Character

Warm, friendly, and playful with a professional core. One deep plum voice carries the words. One energetic orange carries the main action. Soft pastel places hold each idea on its own. Handwritten notes add warmth in small doses only.

## Build mandate

- Build the homepage hero to match the named desktop frame at large widths, then adapt the same content into a calm stacked layout at small widths.
- Use the warm canvas color as the page ground. Use white for floating cards, the link field, and the resolve status card.
- Use `color/brand/primary` for the main action. Use `color/brand/amber` for the header action. Use the purple accent for the single word `Improve.`
- Keep pastel surfaces as places for ideas, never as decoration stacks. One pastel per feature card.
- Use the plum tinted card shadow from the frame for floating cards and the link field.
- Keep visible focus rings on every link, button, and field. Pair status color with status words and counts.

## Colors

Values are verified in the frame and in section 02 of the design system page.

- Canvas: `#FDF7F1`
- Ink primary: `#1F1630`
- Ink secondary: `#3B3452`
- Ink body: `#2F2845`
- Ink muted: `#6B667C` (darkened under spec 0004 so small words pass AA on canvas and on white)
- Inverse: `#FFFFFF` (only on fills where the pairing passes AA, such as the pressed and error fills below)
- Brand primary: `#FF6A1F`
- Brand primary hover: `#E8540F`
- Brand primary pressed: `#C7470A` (inverse words only on this shade, because plum ink on it measures 3.6 to 1 while white measures 4.9 to 1)
- Brand amber: `#FFA726`
- Brand secondary: `#8E44C9`
- Brand butter: `#FFC531`
- Pastel peach blob: `#FFDAD6`
- Pastel peach soft: `#FFF0D4`
- Pastel peach card: `#FFE3DA`
- Pastel butter card: `#FFE294`
- Pastel lavender blob: `#E6D4F8`
- Pastel lavender card: `#E2CCF8`
- Pastel lilac bottom: `#E9DBFA`
- Pastel mint blob: `#D6F1DF`
- Pastel mint card: `#E0F2C8`
- Pastel sky: `#D6E9FB`
- Status open background: `#FFE3DA`, word color `#B83C25` (darkened under spec 0004 so badge words pass AA at badge size)
- Status in review background: `#DDEBFF`, word color `#1D5FBF`
- Status resolved background: `#E2F3DC`, word color `#1F5E2E`
- Success: `#2FA866`
- Error and destructive fill: `#B83C25` (the same darkened step, so white words and error messages pass AA)
- Error hover: `#A23420`. Error pressed: `#97311E`
- Disabled fill: `#F3E7DC` with muted words on it
- Card border soft: `#F5E7D7`. Warm border: `#F3E7DC`. Lilac border: `#E9DBFA`

## Typography

- Display hero: Grandstander ExtraBold, 80px at desktop, ink primary.
- Display accent: Sriracha Regular, 92px at desktop, brand secondary. Reserve this voice for the one emphasis word.
- Body large hero: Plus Jakarta Sans Medium, 23px, line height 34px, ink secondary.
- Body default: Plus Jakarta Sans Medium, 17px, line height 26px.
- Body small card copy: Plus Jakarta Sans Medium, 16px, line height 24px, ink body.
- Label strong: Plus Jakarta Sans Bold, 17px, line height 24px.
- Handwritten accent: Kalam Bold, 19px to 30px. Use for the eyebrow pill, card titles in the hero, and the no login note. Never use it for body copy.
- Wordmark: Plus Jakarta Sans Bold, 32px, ink primary.
- Type tokens mirror every style above as Tailwind text tokens, paired with the matching font utility at each use (`font-display` for Display/Hero, `font-accent` for Display/Accent, `font-hand` for Handwritten/Accent, and `font-sans` for every Plus Jakarta Sans style): `text-display-hero` 80px/84px, `text-display-accent` 92px/100px, `text-heading-1` 32px/40px, `text-heading-2` 24px/32px, `text-heading-3` 21px/28px, `text-heading-4` 17px/24px, `text-body-large` 23px/34px, `text-body-default` 17px/26px, `text-body-small` 16px/24px, `text-caption` 13px/18px, `text-label-strong` 17px/24px, `text-label-small` 13px/18px with 1.2px tracking, and `text-handwritten-accent` 25px/32px.

## Spacing, radius, and shadow

- Spacing follows a 4px scale: 4, 8, 12, 16, 24, 32, 48, and 64.
- Card radius: 18px. Status tile radius: 14px. Eyebrow radius: 14px. Buttons and the link field use pill radius.
- Card shadow: 0px 8px 20px with plum at 10 percent opacity.
- Page gutter: 24px at desktop, 16px at mobile. Page content max width: 1440px.
- Spacing tokens carry the `fig` prefix so they never take over the standard Tailwind container widths: `spacing/2xs` is `--spacing-fig-2xs` (4px), `spacing/xs` is `--spacing-fig-xs` (8px), `spacing/sm` is `--spacing-fig-sm` (12px), `spacing/md` is `--spacing-fig-md` (16px), `spacing/lg` is `--spacing-fig-lg` (24px), `spacing/xl` is `--spacing-fig-xl` (32px), `spacing/2xl` is `--spacing-fig-2xl` (48px), and `spacing/3xl` is `--spacing-fig-3xl` (64px). Utilities look like `gap-fig-xs` and `px-fig-xl`.
- Radius tokens: `radius/sm` 8px, `radius/md` 14px, `radius/lg` 18px, `radius/xl` 24px, `radius/2xl` 31px as `rounded-pill-input`, and `radius/pill` 999px as `rounded-pill`. Buttons and pill fields in code use full rounding at their drawn heights, which matches the pill family.
- Elevation tokens, all in the plum tint `#331A33`: Flat is `shadow-flat` (no shadow, the default), Subtle is `shadow-subtle` (0 2px 8px at 8 percent), Card is `shadow-card` (0 8px 20px at 10 percent), Float is `shadow-float` (0 16px 32px at 12 percent), and Modal is `shadow-modal` (0 24px 48px at 16 percent).

## Components in this build

- Header: logo mark, wordmark, center navigation, sign in pill, and start free pill.
- Link review form: white pill field with a link icon, a persistent label for screen readers, the placeholder sentence from the frame, and an orange submit button. Empty or invalid input shows the error word color with a linked message. Valid input shows a ready message.
- Feature cards: Share a Link, Invite Others, Open Inbox, and Resolve Faster. Each card uses its pastel place from the frame.
- Avatar cluster: the three avatar images from `public/images/avatars/`, shown as circles near the Invite Others card.
- Hero illustration: `public/images/hero/main-hero-illustration.png`. The image already contains the browser mockup, the pin, and two small comment cards.

## Shared parts and focus

Shared parts live in `src/components/ui/` and are built from the updated FigCraft mains. The landing page keeps its own build, with only its brand button word color changed to plum ink.

1. `Button` covers the Primary, Secondary, Icon, and Destructive mains plus the tertiary text specimen as variants. Heights follow the drawings (58px primary, 54px secondary, 52px destructive, 48px icon), width stays fluid by content with 32px side padding on the filled variants, and words sit in plum ink on brand orange and amber fills. Hover uses the hover fills, pressed uses the pressed fills (with inverse words on pressed primary, per the contrast note in Colors above), disabled uses the disabled fill with muted words, and loading swaps in the drawn loading label through `loadingLabel`, blocks clicks, and leaves the tab order while keeping the variant look.
2. `Input` covers the URL and Comment mains. The URL variant is the 62px white pill with the link glyph and the Card shadow. The Comment variant is the 52px pill with the lilac border, and it shows its send button only when the consumer passes `onSend`, with a 44px hit area around the drawn 36px circle so the touch target rule holds. Every field carries a persistent label (visible, or screen reader only with `hideLabel`), and an error message renders under the field in Caption at 8px below it, linked to the field with `aria-describedby` and announced with `role="alert"`.
3. `Badge` covers Badge/Status in its three variants. Each badge pairs its tint with a dot, the status word, and a count when one is passed, so status never rides on color alone.
4. `Avatar` covers Avatar/Default as a circular photo or initials treatment in three drawn sizes (38px, 44px, and 52px) with pastel tones. Decorative use passes `decorative` so assistive tech skips it.
5. Icons live in one custom SVG module at `src/components/ui/icons.tsx`, following section 08: 2px stroke, round caps and joins, plum ink through `currentColor`, sized at 16px inline, 20px in toolbars, and 24px for features. No icon library dependency exists.
6. Keyboard focus on every shared part is a 3px plum ink outline (`#1F1630`) with a 2px offset. Hit areas measure at least 44px. Icon only buttons carry an accessible name. Essential product copy uses Plus Jakarta Sans at 16px and up, with Caption kept to helper and meta uses such as field errors and badge counts. Motion is limited to short hover and focus color transitions that honour reduced motion settings.
7. `Feedback/Pin` and `Card/Feedback` hold no code in this feature. They stay unmapped in `figcraft.connect.json` until the preview surface is settled. Pattern B and its invite by email note likewise stay deferred in the FigCraft review note at the foot of the design system page and are not copied into code.

## FigCraft token mapping

Existing CSS variable names stay. New tokens join them, and this table records the link from each FigCraft token name to its CSS variable in `src/app/globals.css`.

| FigCraft token                          | CSS variable                 | Value   |
| --------------------------------------- | ---------------------------- | ------- |
| color/brand/primary                     | --color-brand                | #FF6A1F |
| color/brand/primary-hover               | --color-brand-hover          | #E8540F |
| brand pressed shade (section 06 states) | --color-brand-pressed        | #C7470A |
| color/brand/amber                       | --color-brand-amber          | #FFA726 |
| color/brand/secondary                   | --color-brand-secondary      | #8E44C9 |
| color/brand/butter                      | --color-brand-butter         | #FFC531 |
| color/brand/plum                        | --color-plum                 | #2A1650 |
| color/bg/canvas                         | --color-canvas               | #FDF7F1 |
| color/bg/warm                           | --color-warm                 | #FFF8EE |
| color/bg/surface                        | --color-surface              | #FFFFFF |
| color/bg/elevated                       | --color-elevated             | #FFFFFF |
| color/text/primary                      | --color-ink                  | #1F1630 |
| color/text/secondary                    | --color-ink-soft             | #3B3452 |
| color/text/body                         | --color-ink-body             | #2F2845 |
| color/text/muted                        | --color-ink-muted            | #6B667C |
| color/text/inverse                      | --color-inverse              | #FFFFFF |
| color/pastel/peach                      | --color-peach                | #FFDAD6 |
| color/pastel/peach-card                 | --color-peach-card           | #FFE3DA |
| color/pastel/butter                     | --color-butter-card          | #FFE294 |
| color/pastel/lavender                   | --color-lilac                | #E6D4F8 |
| color/pastel/mint                       | --color-mint                 | #D6F1DF |
| color/pastel/sky                        | --color-sky                  | #D6E9FB |
| color/success                           | --color-success              | #2FA866 |
| color/warning                           | --color-warning              | #FFA726 |
| color/error                             | --color-error                | #B83C25 |
| color/info                              | --color-info                 | #1D5FBF |
| color/status/open (tint)                | --color-status-open-bg       | #FFE3DA |
| color/status/open (word)                | --color-status-open-text     | #B83C25 |
| color/status/review (tint)              | --color-status-review-bg     | #DDEBFF |
| color/status/review (word)              | --color-status-review-text   | #1D5FBF |
| color/status/resolved (tint)            | --color-status-resolved-bg   | #E2F3DC |
| color/status/resolved (word)            | --color-status-resolved-text | #1F5E2E |
| section 02 card stroke                  | --color-border-soft          | #F5E7D7 |
| section 06 disabled stroke              | --color-border-warm          | #F3E7DC |
| section 06 secondary stroke             | --color-border-lilac         | #E9DBFA |
| section 06 disabled fill                | --color-disabled-fill        | #F3E7DC |
| error hover shade                       | --color-error-hover          | #A23420 |
| error pressed shade                     | --color-error-pressed        | #97311E |

Type tokens map as `text-display-hero`, `text-display-accent`, `text-heading-1` through `text-heading-4`, `text-body-large`, `text-body-default`, `text-body-small`, `text-caption`, `text-label-strong`, `text-label-small`, and `text-handwritten-accent`, each carrying its drawn size and line height from section 03. Spacing tokens map with the `fig` prefix described above, radius tokens map to the `rounded-sm`, `rounded-md`, `rounded-lg`, and `rounded-xl` utilities plus `rounded-pill-input` and `rounded-pill`, and elevation tokens map to `shadow-flat`, `shadow-subtle`, `shadow-card`, `shadow-float`, and `shadow-modal`.

## Responsive behavior

The design file stores no breakpoints, so the small width behavior is derived here. At small widths the headline scales down, the link field stacks its button below the field inside one white pill, the hero illustration spans the content width, and the four feature cards become a two column grid on medium screens and one column on the smallest screens. Decorative blobs, bursts, and arrows are hidden from assistive technology and clipped so they never cause sideways scroll.
