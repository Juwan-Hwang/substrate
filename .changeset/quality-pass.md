---
"@substrate-platform/ui": minor
"@substrate-platform/graphics": patch
"@substrate-platform/content": patch
---

Quality pass.

- ui: `Button` accepts every native button attribute (including `type="submit"`, `aria-*`, `data-*`) and disables itself while `busy`; `Box`/`Stack`/`GlassCard` forward div attributes; `Switch` exposes `role="switch"`, `aria-checked`, `aria-label`, `disabled`, `name` and `id`; no stray whitespace in class names; `buttonVariants` and `BoxProps` are exported.
- graphics: `createLayoutWorker().init()` now rejects instead of hanging forever when the worker reports an error, fails to load, is re-initialised or is terminated. Tests are no longer published.
- content: `stripXmlControlChars` also removes unpaired surrogates and U+FFFE/U+FFFF, so generated feeds are always well-formed XML.
