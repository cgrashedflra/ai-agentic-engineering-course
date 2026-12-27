# Tool discovery: playwright

Date: 2026-12-26
Method: no fresh cache; `npx skills find playwright`, `@playwright/test`; `--list` verified microsoft/playwright-cli, openai/skills. microsoft/playwright repo `--list` found no valid skills (canceled/huge repo). currents-dev repo clone failed (auth/renamed).

## Skill candidates

- playwright-cli — microsoft/playwright-cli — automate browser, test pages, work with Playwright tests. Install: `npx skills add microsoft/playwright-cli@playwright-cli` — 252.2K installs, official Microsoft; verified via `--list` (2 skills).
- playwright-best-practices — currents-dev/playwright-best-practices-skill — best practices. Install: `npx skills add currents-dev/playwright-best-practices-skill@playwright-best-practices` — 125.2K installs, well-known Playwright tooling vendor; repo clone failed via skills CLI 2026-12-26, re-check before install.
- playwright — openai/skills — terminal browser automation via playwright-cli. Install: `npx skills add openai/skills@playwright` — 11.9K installs, official OpenAI; verified via `--list`.
- playwright-generate-test / playwright-explore-website — github/awesome-copilot — 18.4K/15K installs, credible alt for test generation/exploration.

## MCP

- Playwright MCP — microsoft/playwright-mcp (@playwright/mcp) — browser automation via accessibility snapshots. Server: `npx @playwright/mcp@latest` — official Microsoft, 41.5k stars verified 2026-12-26. Note upstream README now favours CLI+SKILLS for coding agents (more token-efficient); MCP for persistent/exploratory loops.
