import { describe, expect, it } from 'vitest';
import { createI18n, formatMessage, MessageSyntaxError } from '../index';
import { localeFromRequest, negotiateLocale, parseAcceptLanguage } from '../negotiate';

describe('formatMessage', () => {
  it('interpolates arguments and formats numbers per locale', () => {
    expect(formatMessage('en', 'Hi {name}!', { name: 'Ada' })).toBe('Hi Ada!');
    expect(formatMessage('de', '{n, number}', { n: 1234.5 })).toBe('1.234,5');
    expect(formatMessage('en', '{p, number, percent}', { p: 0.42 })).toBe('42%');
  });

  it('handles plural, exact matches and offsets', () => {
    const msg = '{n, plural, =0 {No posts} one {# post} other {# posts}}';
    expect(formatMessage('en', msg, { n: 0 })).toBe('No posts');
    expect(formatMessage('en', msg, { n: 1 })).toBe('1 post');
    expect(formatMessage('en', msg, { n: 1200 })).toBe('1,200 posts');
    expect(
      formatMessage('en', '{n, plural, offset:1 =0 {nobody} =1 {you} other {you and # others}}', {
        n: 3,
      }),
    ).toBe('you and 2 others');
  });

  it('uses CLDR plural rules for non-English locales', () => {
    const msg = '{n, plural, one {# plik} few {# pliki} many {# plików} other {# pliku}}';
    expect(formatMessage('pl', msg, { n: 2 })).toBe('2 pliki');
    expect(formatMessage('pl', msg, { n: 5 })).toBe('5 plików');
  });

  it('supports select, selectordinal and nesting', () => {
    expect(
      formatMessage('en', '{g, select, female {She} male {He} other {They}} replied', { g: 'x' }),
    ).toBe('They replied');
    const ord = '{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}';
    expect([1, 2, 3, 4, 11, 22].map((n) => formatMessage('en', ord, { n }))).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '22nd',
    ]);
  });

  it('formats dates in a fixed time zone', () => {
    const d = new Date('2026-12-30T23:30:00Z');
    expect(formatMessage('en-US', '{d, date, long}', { d }, { timeZone: 'Asia/Tokyo' })).toBe(
      'December 31, 2026',
    );
  });

  it('supports quoting literal braces and keeps missing args visible', () => {
    expect(formatMessage('en', "Use '{name}' syntax, it''s easy")).toBe(
      "Use {name} syntax, it's easy",
    );
    expect(formatMessage('en', 'Hi {name}')).toBe('Hi {name}');
  });

  it('reports syntax errors', () => {
    expect(() => formatMessage('en', '{n, plural, one {x}}')).toThrow(MessageSyntaxError);
    expect(() => formatMessage('en', 'oops }')).toThrow(MessageSyntaxError);
  });
});

describe('createI18n', () => {
  const en = {
    nav: { home: 'Home', about: 'About' },
    posts: { count: '{n, plural, one {# post} other {# posts}}' },
  } as const;
  const i18n = createI18n({
    defaultLocale: 'en',
    messages: { en, ja: { nav: { home: 'ホーム' } }, 'pt-BR': {}, pt: { nav: { about: 'Sobre' } } },
  });

  it('translates with fallbacks to the language and default locale', () => {
    expect(i18n.translator('ja')('nav.home')).toBe('ホーム');
    expect(i18n.translator('ja')('posts.count', { n: 2 })).toBe('2 posts');
    expect(i18n.translator('pt-BR')('nav.about')).toBe('Sobre');
  });

  it('rejects unknown keys and locales at compile time', () => {
    const t = i18n.translator('en');
    // @ts-expect-error — not a key of the default catalogue
    expect(t('nav.nope')).toBe('nav.nope');
    // @ts-expect-error — not a configured locale
    expect(() => i18n.translator('fr')).not.toThrow();
  });

  it('lists missing keys per locale', () => {
    expect(i18n.missingKeys().ja).toEqual(['nav.about', 'posts.count']);
  });

  it('builds hreflang alternates', () => {
    expect(i18n.alternates('/posts/a')).toEqual({
      en: '/posts/a',
      ja: '/ja/posts/a',
      'pt-BR': '/pt-BR/posts/a',
      pt: '/pt/posts/a',
      'x-default': '/posts/a',
    });
  });

  it('validates catalogue syntax eagerly', () => {
    expect(() =>
      createI18n({ defaultLocale: 'en', messages: { en: { bad: '{x, plural, one {}}' } } }),
    ).toThrow(MessageSyntaxError);
  });
});

describe('negotiation', () => {
  it('parses and sorts Accept-Language by quality', () => {
    expect(parseAcceptLanguage('fr;q=0.5, ja-JP, en;q=0.8, *;q=0')).toEqual([
      { tag: 'ja-JP', q: 1 },
      { tag: 'en', q: 0.8 },
      { tag: 'fr', q: 0.5 },
    ]);
  });

  it('negotiates by truncation then language siblings', () => {
    expect(negotiateLocale(['zh-Hant-TW'], ['en', 'zh-Hant'], 'en')).toBe('zh-Hant');
    expect(negotiateLocale(['pt-PT'], ['en', 'pt-BR'], 'en')).toBe('pt-BR');
    expect(negotiateLocale(['ko'], ['en', 'ja'], 'en')).toBe('en');
  });

  it('resolves request locale: path → cookie → header → default', () => {
    const opts = { locales: ['en', 'ja'] as const, defaultLocale: 'en' as const };
    expect(localeFromRequest(new Request('https://x.dev/ja/posts'), opts)).toEqual({
      locale: 'ja',
      source: 'path',
    });
    expect(
      localeFromRequest(
        new Request('https://x.dev/', { headers: { cookie: 'a=1; locale=ja' } }),
        opts,
      ),
    ).toEqual({ locale: 'ja', source: 'cookie' });
    expect(
      localeFromRequest(
        new Request('https://x.dev/', { headers: { 'accept-language': 'ja-JP,en;q=0.5' } }),
        opts,
      ),
    ).toEqual({ locale: 'ja', source: 'header' });
    expect(localeFromRequest(new Request('https://x.dev/'), opts)).toEqual({
      locale: 'en',
      source: 'default',
    });
  });
});
