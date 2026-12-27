# Tool discovery: cloudflare-r2 (also searched: r2, s3, @aws-sdk/client-s3, "cloudflare r2")

Date: 2026-12-26
Method: no fresh cache; `npx skills find` per alias; `--list` verified cloudflare/skills (25 skills) and jezweb/claude-skills (56 skills).

## Skill candidates

- cf-cli — cloudflare/skills — official Cloudflare cf CLI incl. R2 resource commands, wrangler migration. Install: `npx skills add cloudflare/skills@cf-cli` — 66.1K installs, official Cloudflare; verified via `--list`.
- cloudflare-r2 — jezweb/claude-skills — R2-specific. Install: `npx skills add jezweb/claude-skills@cloudflare-r2` — only 462 installs, single-author; R2-specific but low trust/provenance — vet content before adopting.
- basin — cloudflare/skills — R2 Iceberg/Pipelines/SQL analytics, not general S3 object storage. 73.2K installs.
- Declined: aws/agent-toolkit-for-aws s3 skills (9.2K etc.) — AWS S3-centric, wrong endpoint/auth model for R2; `@aws-sdk/client-s3` search returned only ≤22-install hits — nothing credible.

Installed: none in .agents/skills for cloudflare/r2.

## MCP

- Cloudflare API MCP Server (recommended) — cloudflare/mcp — broad Cloudflare APIs incl. R2 via code execution. URL: https://mcp.cloudflare.com/mcp — official Cloudflare, verified via cloudflare/mcp-server-cloudflare README (4.6k stars) 2026-12-26.
- Cloudflare Docs MCP — https://docs.mcp.cloudflare.com/mcp — up-to-date Cloudflare reference incl. R2.
- No dedicated R2 MCP server listed in current official Cloudflare MCP repo (2026-12-26).
