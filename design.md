# Review It design notes

Source: FigCraft file `review it`, frame `Review It – Desktop` (1536 by 1024), plus the `Review It — Design System` page in the same file. Token values live in `src/app/globals.css`. Font loading lives in `src/app/layout.tsx`.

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
- Ink muted: `#77718A`
- Brand primary: `#FF6A1F`
- Brand primary hover: `#E8540F` (inferred in the design system)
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
- Status open background: `#FFE3DA`, word color `#D8462B`
- Status in review background: `#DDEBFF`, word color `#1D5FBF`
- Status resolved background: `#E2F3DC`, word color `#1F5E2E`
- Success: `#2FA866`

## Typography

- Display hero: Grandstander ExtraBold, 80px at desktop, ink primary.
- Display accent: Sriracha Regular, 92px at desktop, brand secondary. Reserve this voice for the one emphasis word.
- Body large hero: Plus Jakarta Sans Medium, 23px, line height 34px, ink secondary.
- Body default: Plus Jakarta Sans Medium, 17px, line height 26px.
- Body small card copy: Plus Jakarta Sans Medium, 16px, line height 24px, ink body.
- Label strong: Plus Jakarta Sans Bold, 17px, line height 24px.
- Handwritten accent: Kalam Bold, 19px to 30px. Use for the eyebrow pill, card titles in the hero, and the no login note. Never use it for body copy.
- Wordmark: Plus Jakarta Sans Bold, 32px, ink primary.

## Spacing, radius, and shadow

- Spacing follows a 4px scale: 4, 8, 12, 16, 24, 32, 48, and 64.
- Card radius: 18px. Status tile radius: 14px. Eyebrow radius: 14px. Buttons and the link field use pill radius.
- Card shadow: 0px 8px 20px with plum at 10 percent opacity.
- Page gutter: 24px at desktop, 16px at mobile. Page content max width: 1440px.

## Components in this build

- Header: logo mark, wordmark, center navigation, sign in pill, and start free pill.
- Link review form: white pill field with a link icon, a persistent label for screen readers, the placeholder sentence from the frame, and an orange submit button. Empty or invalid input shows the error word color with a linked message. Valid input shows a ready message.
- Feature cards: Share a Link, Invite Others, Open Inbox, and Resolve Faster. Each card uses its pastel place from the frame.
- Avatar cluster: the three avatar images from `public/images/avatars/`, shown as circles near the Invite Others card.
- Hero illustration: `public/images/hero/main-hero-illustration.png`. The image already contains the browser mockup, the pin, and two small comment cards.

## Responsive behavior

The design file stores no breakpoints, so the small width behavior is derived here. At small widths the headline scales down, the link field stacks its button below the field inside one white pill, the hero illustration spans the content width, and the four feature cards become a two column grid on medium screens and one column on the smallest screens. Decorative blobs, bursts, and arrows are hidden from assistive technology and clipped so they never cause sideways scroll.
