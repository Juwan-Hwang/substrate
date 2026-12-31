---
"@substrate-platform/db": patch
"@substrate-platform/site": patch
"create-substrate-site": patch
---

Fixes found while raising coverage to 90%+:

- db: the Turso read-replica guard could be bypassed by leading SQL comments or `WITH … DELETE/INSERT/UPDATE` CTEs; `batch()` now forwards the transaction mode.
- site: OTLP header parsing no longer truncates values containing `=` (e.g. base64 Basic auth).
- create-substrate-site: the generated `lib/logs.ts` header is now rewritten for the new site instead of keeping the template blurb.
