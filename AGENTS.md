# AGENTS.md

Guidance for AI coding agents (and humans in a hurry) working in this repository.

## What this is

Substrate is a **platform**, not an application: a Bun + Turborepo monorepo of
`@substrate-platform/*` packages for building content sites on Next.js, plus
example applications that prove the packages work for outside consumers.

```
packages/   platform packages (published to npm, fixed version group)
examples/   consumer applications (never published)
crates/     Rust → WASM (layout engine, content parsing)
scripts/    repo tooling (boundary check, packaging, publish helpers)
docs/       architecture and consumer documentation
```

## Commands

Always use `bun run <script>` — bare `bun test` / `bun build` invoke Bun's
built-in tools, not the project scripts.

| Task | Command |
| --- | --- |
| Install | `bun install` |
| Everything CI gates on | `bun run check` (lint + boundary + typecheck + test) |
| Build | `bun run build` (low-memory machines: `bun run build -- --concurrency=1`) |
| Unit tests | `bun run test` (Vitest per package) |
| E2E | `bun run test:e2e` (Playwright against `examples/northstar`) |
| Package validation | `bun run lint:packages` (publint + attw; build first) |
| One package | `bun run test --filter=@substrate-platform/auth` |
| Rust | `cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace` |

## Hard rules

1. **Platform/application boundary.** Code in `packages/*/src` must never
   import from `examples/` or reference application brands. `bun run
   boundary:check` enforces this; see `CONTRIBUTING.md` and
   `.boundary-patterns.json`.
2. **Strict TypeScript.** `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`
   and friends are on. Do not weaken compiler options or add `any`/`@ts-ignore`
   to get a build green.
3. **ESM only.** Relative imports in source are extensionless; the build adds
   `.js` (`scripts/fix-import-extensions.ts`). Every package exports `types` first.
4. **Security defaults stay on.** Auth fails closed, Turnstile fails closed,
   forwarded headers are untrusted unless `trustProxy` is set, CSP has no
   nonce-less `'strict-dynamic'`. Changes that relax these need a test that
   explains why.
5. **Accessibility is a gate.** Text tokens must keep ≥ 4.5:1 contrast
   (`packages/tokens/test`), and Lighthouse accessibility < 0.9 fails CI.
6. **User-facing package changes need a changeset** (`bunx changeset`).
7. **Tests with behaviour changes.** Every bug fix gets a regression test.

## Conventions

- Formatting/linting: Biome (`bunx biome check --write .`) + oxlint.
- Commits: Conventional Commits (`feat(auth): …`, `fix(edge): …`).
- Dependencies: one version per dependency across the workspace (`sherif`).
- Keep packages framework-agnostic where possible (`Request`/`Response`, not
  Next.js-specific types), except `site` which is Next.js by design.
