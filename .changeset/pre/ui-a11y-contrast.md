---
"@substrate-platform/ui": minor
---

Accessibility (found by the new Storybook axe gate):

- Tinted buttons and badges now use `--substrate-ink-*` text (status hue mixed with the theme's primary text) so small text clears WCAG AA 4.5:1 on every tint and hover state in both themes; `btn-primary` uses `--substrate-accent-solid` behind white text.
- **Breaking (types):** `Switch` now requires an accessible name — pass `label` (rendered visibly), `aria-label` or `aria-labelledby`.
