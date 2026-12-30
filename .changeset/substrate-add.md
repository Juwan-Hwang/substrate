---
"create-substrate-site": minor
---

New `substrate add <feature>` command (also `create-substrate-site add`): idempotently adds `health`, `vitals`, `i18n` or `seo` to an existing site, writing the route/component files and the matching `@substrate-platform/*` dependency with the site's existing version spec. Supports `--force`, `--dry-run` and `--cwd`. Programmatic API: `addFeature()`.
