---
"@substrate-platform/contracts": minor
"@substrate-platform/db": minor
"@substrate-platform/content": patch
"@substrate-platform/ai": patch
"@substrate-platform/edge": patch
"@substrate-platform/graphics": patch
"@substrate-platform/site": patch
"@substrate-platform/ui": patch
"@substrate-platform/observability": patch
---

- **zod 4** across the platform (`zod@^4.6.7`, `@asteasolutions/zod-to-openapi@^8`, `drizzle-zod@^0.8`). Consumers using zod 3 schemas with these packages must upgrade.
- db: schemas keep their inferred types instead of being widened to `z.ZodType`.
- Removed unused runtime dependencies (content no longer pulls in `@vercel/og`, `velite` or `zod`; ai no longer pulls in `@ai-sdk/react` or `db`; edge no longer pulls in `db`/`zod`; graphics drops `@react-three/postprocessing`; site drops `auth`), shrinking install size for consumers.
- Type declarations now use explicit `.js` specifiers, so every package resolves correctly under `moduleResolution: node16/nodenext` (verified with `attw`).
- graphics exports its TSL shaders (`noiseDisplacement`, `edgeGlow`) and `GRAPH_LAYOUT_WGSL`.
