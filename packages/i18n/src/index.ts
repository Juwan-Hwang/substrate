/**
 * @substrate-platform/i18n — zero-dependency, type-safe internationalisation.
 *
 * ```ts
 * import { createI18n } from '@substrate-platform/i18n';
 *
 * const en = {
 *   nav: { home: 'Home' },
 *   posts: { count: '{n, plural, =0 {No posts} one {# post} other {# posts}}' },
 * } as const;
 *
 * const i18n = createI18n({
 *   defaultLocale: 'en',
 *   messages: { en, ja: { nav: { home: 'ホーム' } } },
 * });
 *
 * const t = i18n.translator('ja');
 * t('nav.home');               // 'ホーム'
 * t('posts.count', { n: 3 });  // falls back to 'en': '3 posts'
 * ```
 *
 * Keys are checked at compile time against the default locale's messages, and
 * every message's ICU syntax is validated eagerly when the catalogue is built.
 */
import { compileMessage, formatMessage, type MessageValues } from './format';

export {
  compileMessage,
  type FormatOptions,
  formatMessage,
  MessageSyntaxError,
  type MessageValue,
  type MessageValues,
} from './format';
export {
  type LocaleFromRequestOptions,
  type LocaleRange,
  localeFromRequest,
  negotiateLocale,
  parseAcceptLanguage,
} from './negotiate';

/** A nested message catalogue. Leaves are ICU message strings. */
export type Messages = { readonly [key: string]: string | Messages };

/** Dotted paths to every leaf of a catalogue: `'nav.home' | 'posts.count'`. */
export type MessageKey<M> = {
  [K in keyof M & string]: M[K] extends string
    ? K
    : M[K] extends Messages
      ? `${K}.${MessageKey<M[K]>}`
      : never;
}[keyof M & string];

/** Deep-partial catalogue for non-default locales. */
export type PartialMessages<M> = {
  readonly [K in keyof M]?: M[K] extends string ? string : PartialMessages<M[K]>;
};

export type Translator<M extends Messages> = {
  (key: MessageKey<M>, values?: MessageValues): string;
  /** Whether a key resolves for this locale (including fallbacks). */
  has(key: string): boolean;
  readonly locale: string;
};

function flatten(
  messages: unknown,
  prefix = '',
  out = new Map<string, string>(),
): Map<string, string> {
  if (messages && typeof messages === 'object') {
    for (const [key, value] of Object.entries(messages)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (typeof value === 'string') {
        compileMessage(value); // fail fast on syntax errors
        out.set(path, value);
      } else {
        flatten(value, path, out);
      }
    }
  }
  return out;
}

export function createI18n<
  const T extends Record<string, Messages>,
  const D extends keyof T & string,
>(config: {
  defaultLocale: D;
  /** The default locale's catalogue is the source of truth; others may be partial. */
  messages: T & { [K in keyof T]: PartialMessages<T[D]> };
  fallbacks?: Partial<Record<keyof T & string, readonly (keyof T & string)[]>>;
  onMissingKey?: (key: string, locale: keyof T & string) => string;
  /** IANA time zone for date/time arguments. */
  timeZone?: string;
}) {
  type L = keyof T & string;
  type M = T[D];
  const locales = Object.keys(config.messages) as L[];
  const tables = new Map<L, Map<string, string>>(
    locales.map((l) => [l, flatten(config.messages[l])]),
  );

  const chain = (locale: L): L[] => {
    const seen = new Set<L>();
    const result: L[] = [];
    const push = (l: L) => {
      if (!seen.has(l) && tables.has(l)) {
        seen.add(l);
        result.push(l);
      }
    };
    push(locale);
    for (const l of config.fallbacks?.[locale] ?? []) push(l);
    // Implicit language fallback: 'pt-BR' → 'pt'.
    const language = locale.split('-')[0] as L;
    push(language);
    push(config.defaultLocale);
    return result;
  };

  const lookup = (locale: L, key: string): { locale: L; source: string } | undefined => {
    for (const l of chain(locale)) {
      const source = tables.get(l)?.get(key);
      if (source !== undefined) return { locale: l, source };
    }
    return undefined;
  };

  const formatOptions = config.timeZone ? { timeZone: config.timeZone } : {};

  return {
    locales,
    defaultLocale: config.defaultLocale,
    /** A bound translator for one locale (cheap; create per request). */
    translator(locale: L): Translator<M> {
      const t = ((key: string, values?: MessageValues): string => {
        const hit = lookup(locale, key);
        if (!hit) return config.onMissingKey?.(key, locale) ?? key;
        return formatMessage(hit.locale, hit.source, values, formatOptions);
      }) as unknown as Translator<M>;
      t.has = (key: string) => lookup(locale, key) !== undefined;
      Object.defineProperty(t, 'locale', { value: locale, enumerable: true });
      return t;
    },
    /** Keys present in the default locale but missing (with no fallback hit) elsewhere. */
    missingKeys(): Record<L, string[]> {
      const base = [...(tables.get(config.defaultLocale)?.keys() ?? [])];
      return Object.fromEntries(
        locales.map((l) => [l, base.filter((k) => !tables.get(l)?.has(k))]),
      ) as Record<L, string[]>;
    },
    /** hreflang alternates for a path: `{ en: '/posts/a', ja: '/ja/posts/a', 'x-default': '/posts/a' }`. */
    alternates(path: string, options: { prefixDefault?: boolean } = {}): Record<string, string> {
      const clean = path.startsWith('/') ? path : `/${path}`;
      const localized = (l: L) =>
        l === config.defaultLocale && !options.prefixDefault
          ? clean
          : `/${l}${clean === '/' ? '' : clean}`;
      return {
        ...Object.fromEntries(locales.map((l) => [l, localized(l)])),
        'x-default': localized(config.defaultLocale),
      };
    },
  };
}

export type I18n = ReturnType<typeof createI18n>;
