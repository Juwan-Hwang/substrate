# @substrate-platform/i18n

Zero-dependency, type-safe internationalisation built on the platform's native `Intl`.

- ICU MessageFormat subset: arguments, `number` / `date` / `time`, `plural` (with `=n` and `offset:`), `selectordinal`, `select`, quoting
- Compile-time checked keys (`t('nav.home')`), eager syntax validation of every catalogue
- Fallback chains (`pt-BR → pt → default`), `missingKeys()` for CI gates
- RFC 4647 locale negotiation, `localeFromRequest()` for any `Request` (Next middleware, Workers, Bun)
- `alternates()` produces hreflang maps for `@substrate-platform/site/seo` sitemaps

```ts
import { createI18n } from '@substrate-platform/i18n';
import { localeFromRequest } from '@substrate-platform/i18n/negotiate';

const i18n = createI18n({
  defaultLocale: 'en',
  messages: {
    en: { posts: { count: '{n, plural, =0 {No posts} one {# post} other {# posts}}' } },
    ja: { posts: { count: '{n, plural, other {#件の投稿}}' } },
  },
});

const { locale } = localeFromRequest(request, { locales: i18n.locales, defaultLocale: 'en' });
i18n.translator(locale)('posts.count', { n: 3 });
```
