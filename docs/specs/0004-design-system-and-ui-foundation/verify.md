# Verify: Design system and UI foundation · spec 0004 · updated 2026-12-26

_Steps derived from spec 0004 acceptance criteria. `/check verify` can run these; `/test` can lock the durable ones._

## UI / manual

- [ ] Render each shipped part and state on a temporary dev route, tab to every control, and expect a 3px plum ink outline with 2px offset on canvas, white, pastel, and brand fill backgrounds → AC-5
- [ ] Set a Button to loading with a loading label, click it, and expect the drawn label change, blocked clicks, and no tab stop → AC-4
- [ ] Put an Input into its error state and expect the caption message 8px below the field, linked to the field, announced on appear, and readable in the darker error color → AC-4, AC-6
- [ ] Render disabled Button and Input states and expect the disabled fill with muted words → AC-4
- [ ] Render Badge in Open, In Review, and Resolved with counts and expect dot plus word plus count, never color alone → AC-5
- [ ] Open the landing page and expect plum ink words on the orange Start Review button and the amber Start Free button, with no other landing change → AC-7
- [ ] Inspect the FigCraft design system page and expect no inferred mark on shipped values in sections 02 to 06, 08, and 09, the Pattern B invite note logged as deferred, and the contrast rulings present in the file → AC-1
- [ ] Read figcraft.connect.json and expect 8 mapped mains with only Card/Feedback and Feedback/Pin unmapped → AC-9

## Commands

- [ ] `bun run lint` → clean → AC-10
- [ ] `bun run format:check` → clean → AC-10
- [ ] `bun run typecheck` → clean → AC-10
- [ ] Compute contrast from the tokens in src/app/globals.css: plum ink on brand orange (6.0 to 1) and on amber (8.9 to 1), darker Open word on the Open tint (4.7 to 1), darker muted on canvas (5.2 to 1) and on white (5.5 to 1) → AC-6
- [ ] Confirm the boundaries: no Feedback/Pin or Card/Feedback code, no dark tokens, and no shadcn, Radix, or icon library dependency in package.json → AC-11

## Acceptance criteria coverage

- AC-1 covered by the FigCraft inspection step · AC-2 covered by the token mirror in src/app/globals.css, the mapping table in design.md, and the command checks · AC-3 covered by the temporary route render of Button, Input, Badge, and Avatar · AC-4 covered by the loading, error, and disabled steps · AC-5 covered by the tab and focus step plus the badge step · AC-6 covered by the contrast computation and error step · AC-7 covered by the landing check · AC-8 covered by the icon module in src/components/ui/icons.tsx with no icon dependency and no custom breakpoints · AC-9 covered by the mapping file step · AC-10 covered by the three command checks · AC-11 covered by the boundary confirmations and the design.md update
