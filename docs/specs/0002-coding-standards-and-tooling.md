# 0002. Coding standards and tooling

**Date**: 2026-12-25
**Status**: Accepted

## Summary

You will use Biome 2.6.12 as the project formatter and Lefthook 2.3.3 to run Git hooks, while ESLint stays the only linter. Biome formats every file type it supports, including code, styles, config, YAML, and Markdown, with settings that match the existing two space style. The hooks check staged files before a commit and run the full lint, format check, and type check before a push, so the repository stays clean as later features land.

## Context

The scaffold from spec 0001 already has ESLint with `eslint-config-next`, Tailwind CSS v4, strict TypeScript, and Bun. Feature 2 of `docs/scope/scope.md` asks for root `AGENTS.md` to reflect the real stack and for lint and format to run clean, plus commit hooks installed from the scaffolded project. The earlier audit pass captured those conventions, but no formatter, no format script, and no hook tool were chosen or installed.

Without a format standard and hooks, each new feature adds its own spacing and quote style, and broken formatting or types reach commits unnoticed. A `.git` folder now exists at the root with no commits yet, so hooks have a home. The hooks need to stay fast during commits while still catching full project problems before a push. No regulated data or secrets are involved, so no compliance rules shape this decision.

## Requirements

**User stories**:

- As a contributor, I want one command to format the whole project and one to check formatting without writing, so my edits always match the team style.
- As a contributor, I want Git hooks to check my work automatically, so broken formatting, lint errors, and type errors do not land in commits or pushes.
- As a new contributor, I want `AGENTS.md` to describe the real tools and commands, so I can run the same checks locally on day one.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

- **AC-1**: Root `AGENTS.md` reflects the real stack and documents the installed tooling commands, formatting rules, and hook behavior.
- **AC-2**: `bun run format` formats all supported files according to `biome.json`, and `bun run format:check` passes clean on the repository with no diffs.
- **AC-3**: `bun run lint` and `bun run typecheck` pass clean on the repository.
- **AC-4**: The pre-commit hook formats staged files with Biome, auto stages the formatting fixes, and then runs ESLint on staged JavaScript and TypeScript files; a lint failure blocks the commit.
- **AC-5**: The pre-push hook runs `bun run lint`, `bun run format:check`, and `bun run typecheck` in order across the whole project and blocks the push on the first failure.
- **AC-6**: Hook checks skip cleanly when no staged files match and never fail because of ignored or unsupported file types.
- **AC-7**: `bun install` installs Lefthook hooks in a git checkout and exits 0 outside a git checkout without breaking installation.
- **AC-8**: ESLint remains the sole linter, with `linter.enabled: false` and `assist.enabled: false` in `biome.json`, so no overlapping lint rules are introduced.

## Options considered

### Option 1: Biome formatter plus Lefthook hooks

Biome 2.6.12 handles formatting for code, styles, JSON, YAML, GraphQL, and Markdown, while ESLint keeps all lint rules. Lefthook 2.3.3 runs a piped pre-commit and pre-push from one `lefthook.yml`, with staged file placeholders and automatic staging of fixed files built in.

**Pros**:

- One fast native binary covers the broad file scope you chose, including Markdown and YAML.
- Biome's output is nearly identical to Prettier, so later migration is cheap.
- One Lefthook config replaces separate hook scripts and staged file filtering packages.

**Cons**:

- Smaller community than Prettier and Husky, so contributors may need a short orientation.
- Experiments such as HTML formatting are opt in and stay off by default.

### Option 2: Prettier with Tailwind plugin plus Lefthook hooks

Prettier 3.10.3 formats all supported file types, with `prettier-plugin-tailwindcss` 0.8.1 sorting Tailwind classes, and Lefthook runs the hooks.

**Pros**:

- Widest editor and ecosystem support, plus automatic Tailwind class sorting.
- Keeps ESLint as the single linter.

**Cons**:

- Slower than Biome on full repo runs and needs a second package for Tailwind class order.
- Adds a plugin dependency that must stay in step with Tailwind v4.

### Option 3: Biome formatter plus Husky and lint-staged

Biome formats files, while Husky 9.1.7 runs hook scripts and lint-staged 17.7.1 filters staged files.

**Pros**:

- Husky and lint-staged are the most familiar Git hook setup in React projects.
- Lint-staged has well known staging behavior for fixed files.

**Cons**:

- Splits hook behavior across `.husky/` scripts and a lint-staged config, so pre-commit and pre-push rules live in different places.
- Adds two hook packages where one Lefthook config covers both hooks.

### Option 4: Document the standard without automated hooks

Record the formatting and lint rules in `AGENTS.md` and run checks by hand.

**Pros**:

- Zero new dependencies or hook install steps.

**Cons**:

- Nothing stops unformatted or broken code from landing, which defeats the scope's clean lint and format goal.

## Decision

**Chosen option**: Option 1: Biome formatter plus Lefthook hooks

Install `@biomejs/biome` 2.6.12 and `lefthook` 2.3.3 as dev dependencies. Biome formats, ESLint lints, TypeScript checks types, and Lefthook enforces all three in Git hooks.

## Rationale

The scope calls for lint and format to run clean and for commit hooks to exist on a fresh Bun and Next.js 16 project. Biome's native speed keeps full repo format checks cheap enough for a pre-push gate, and its language support covers the broad format scope you chose without adding a second formatter. Turning off Biome's linter and assist tools avoids duplicate rules with `eslint-config-next`, which already carries the Next.js and TypeScript rules the scaffold ships with.

Lefthook fits the two hook jobs you picked because one `lefthook.yml` holds both the staged file checks and the full project checks. Its piped execution makes the format job finish before the lint job reads the same files, and its `stage_fixed` option handles auto staging without a separate package. Prettier and Husky were the initial recommendation for familiarity, and both would work; Biome and Lefthook trade some community familiarity for fewer moving parts and faster checks.

## Standard definition

**Canonical pattern**:

`package.json` scripts:

```json
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "eslint",
  "format": "biome format --write",
  "format:check": "biome format",
  "typecheck": "tsc --noEmit",
  "prepare": "lefthook install"
}
```

The `prepare` script is best effort: it calls `lefthook install` only when `.git` exists at the root, skips cleanly when it does not, and propagates Lefthook's exit code when it does. Bun's postinstall for the `lefthook` package may already install hooks; the guard ensures `bun install` never fails outside a git checkout.

`biome.json` (formatter settings match the existing two space, double quote style, with 100 columns to avoid unnecessary churn in JSX):

```json
{
  "$schema": "https://biomejs.dev/schemas/2.6.12/schema.json",
  "vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true },
  "files": { "includes": ["**", "!bun.lock", "!!node_modules", "!!.next"] },
  "formatter": { "indentStyle": "space", "indentWidth": 2, "lineWidth": 100 },
  "javascript": { "formatter": { "quoteStyle": "double" } },
  "linter": { "enabled": false },
  "assist": { "enabled": false }
}
```

`lefthook.yml` (piped so formatting finishes before linting, and pre-push stops at the first failing check):

```yaml
pre-commit:
  piped: true
  commands:
    format:
      run: bunx biome format --write --no-errors-on-unmatched --files-ignore-unknown=true {staged_files}
      stage_fixed: true
    lint:
      glob: "*.{js,jsx,mjs,cjs,ts,tsx}"
      run: bunx eslint --no-warn-ignored {staged_files}

pre-push:
  piped: true
  commands:
    lint:
      run: bun run lint
    format:
      run: bun run format:check
    typecheck:
      run: bun run typecheck
```

**Replaces**:

- No formatter, no `format` or `format:check` script, and no explicit `typecheck` script.
- Manual checking of staged files before commit or push.
- Any drift between formatting and linting caused by two tools owning overlapping rules.

**Enforcement**:

- `biome.json` owns formatting rules and file exclusions, with `.gitignore` honored through `vcs.useIgnoreFile`.
- `eslint.config.mjs` owns all lint rules.
- `tsconfig.json` owns type checking rules.
- `lefthook.yml` enforces the staged and full project checks on `pre-commit` and `pre-push`, installed by `prepare`.

**Rollout**:

- Single migration pass: install tools and configs, then run `bun run format` once over the existing scaffold and docs so `format:check`, `lint`, and `typecheck` all pass together.

**Exceptions**:

- `bun.lock` and generated or ignored paths are excluded from formatting.
- Biome's experimental HTML formatter stays disabled, so `.html` is not formatted until it is explicitly enabled.
- ESLint's lint job in pre-commit only receives JavaScript and TypeScript files; other staged file types are checked for formatting only.

## Feature design

**Data model**: Not applicable. This feature adds configuration and scripts only, with no database entities or migrations.

**Value sourcing** (every value each check produces or uses names its source):

| Action                  | Value produced or checked                  | Source                                                                                            |
| ----------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `format`                | Formatted file contents and target paths   | `biome.json` formatter settings and `files.includes`, plus `.gitignore` via `vcs.useIgnoreFile`   |
| `format:check`          | Pass or fail and diff output               | Same `biome.json` rules as `format`, read only                                                    |
| `lint`                  | Lint findings                              | `eslint.config.mjs` with `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript` |
| `typecheck`             | Type errors                                | `tsconfig.json` with strict mode, via `tsc --noEmit`                                              |
| `pre-commit` format job | Staged file list and fixed files           | Git index through Lefthook `{staged_files}`; `stage_fixed: true` re-adds files changed by Biome   |
| `pre-commit` lint job   | Staged JavaScript and TypeScript file list | Git index through Lefthook `{staged_files}`, filtered by the job `glob`                           |
| `pre-push`              | Full project check results                 | `bun run lint`, `bun run format:check`, `bun run typecheck`, in that order                        |
| `prepare`               | Hooks installed or skipped                 | Presence of `.git` at the root; hook definitions in `lefthook.yml`                                |

**Key invariants**:

- `format` and `format:check` use the same `biome.json`, so formatting is idempotent and the check always agrees with the writer.
- ESLint is the only linter and Biome's assist actions stay off, so no tool rewrites code that another tool disagrees with.
- Pre-commit runs format before lint via `piped: true`, so the lint job reads formatted files.
- Pre-push blocks the push on the first nonzero exit from any of the three checks.

**Security model**: Local developer tooling only. Hooks are a convenience, not an authorization boundary; Git allows `--no-verify`, so CI is the eventual enforcement point. No secrets, credentials, or environment variables are introduced.

**Critical test scenarios**:

- Happy path: run `bun run lint`, `bun run format:check`, and `bun run typecheck` on the clean repo, all exit 0, verifies **AC-2** and **AC-3**.
- Formatting: put an unformatted file in a scratch path, run `bun run format` then `bun run format:check`, the file is fixed and the check passes, verifies **AC-2**.
- Pre-commit: stage an unformatted file with a lint error, run `lefthook run pre-commit`, formatting is applied and auto staged, then ESLint fails and blocks the commit; stage only an unformatted clean file, formatting is applied and auto staged, verifies **AC-4**.
- Pre-push: run `lefthook run pre-push` on the clean repo and all three checks pass; introduce a type error and confirm the hook stops with a nonzero exit, verifies **AC-5**.
- Edge cases: run hooks with no staged files and with ignored or unsupported file types staged, both skip cleanly; run `bun install` in a directory without `.git`, install exits 0, verifies **AC-6** and **AC-7**.

## Consequences

**Positive**:

- One fast formatter handles all supported file types with one config file.
- One `lefthook.yml` defines both hooks with built in staged file handling.
- ESLint keeps the Next.js rules from `eslint-config-next` with no duplicate linting.

**Negative / tradeoffs**:

- Biome and Lefthook are less familiar than Prettier and Husky, so `AGENTS.md` carries a short onboarding note.
- Auto staging formatting fixes can pull unrelated unstaged edits into the commit when a file is partially staged; review the staged diff before committing.
- Hooks are local only and can be skipped with `--no-verify`, so there is no CI enforcement yet.
- The first `bun run format` pass reformats existing scaffold files, so the tooling change touches files beyond the config itself.

**Neutral**:

- No environment variables or secrets are added.
- `html.formatter.enabled` stays off, so HTML formatting is deferred until needed.
- Formatting runs at 100 columns with two spaces and double quotes to match the existing source style.

## Follow-up

- [ ] Add a CI workflow on the git host that runs `bun run lint`, `bun run format:check`, and `bun run typecheck`, since local hooks can be bypassed
- [ ] Enable Biome's experimental HTML formatter only if HTML files become part of the app
