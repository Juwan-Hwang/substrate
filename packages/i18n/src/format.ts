/**
 * A compact ICU MessageFormat subset, compiled once and cached.
 *
 * Supported:
 *   - `{name}`                                  argument
 *   - `{n, number}` / `{n, number, percent}`    Intl.NumberFormat (style: percent | integer | compact)
 *   - `{d, date}` / `{d, date, long}`           Intl.DateTimeFormat (dateStyle: short|medium|long|full)
 *   - `{d, time}` / `{d, time, short}`          Intl.DateTimeFormat (timeStyle)
 *   - `{n, plural, =0 {none} one {# item} other {# items}}`
 *   - `{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}`
 *   - `{g, select, female {she} male {he} other {they}}`
 *   - `'{'` quoting for literal braces (`''` for a literal apostrophe)
 *
 * Everything runs on the platform's native `Intl` — no runtime dependency.
 */

export type MessageValue = string | number | bigint | Date | boolean | null | undefined;
export type MessageValues = Record<string, MessageValue>;

type Node =
  | { t: 'text'; v: string }
  | { t: 'arg'; name: string }
  | { t: 'pound' }
  | { t: 'fmt'; name: string; kind: 'number' | 'date' | 'time'; style?: string }
  | {
      t: 'branch';
      name: string;
      kind: 'plural' | 'selectordinal' | 'select';
      offset: number;
      options: Record<string, Node[]>;
    };

export class MessageSyntaxError extends Error {
  constructor(message: string, source: string, index: number) {
    super(`${message} at ${index} in "${source}"`);
    this.name = 'MessageSyntaxError';
  }
}

function parse(source: string): Node[] {
  let i = 0;

  const parseNodes = (inBranch: boolean, inPlural: boolean): Node[] => {
    const nodes: Node[] = [];
    let text = '';
    const flush = () => {
      if (text) nodes.push({ t: 'text', v: text });
      text = '';
    };

    while (i < source.length) {
      const ch = source[i] as string;
      if (ch === "'") {
        const next = source[i + 1];
        if (next === "'") {
          text += "'";
          i += 2;
          continue;
        }
        if (next === '{' || next === '}' || (inPlural && next === '#')) {
          const end = source.indexOf("'", i + 1);
          if (end === -1) throw new MessageSyntaxError('Unterminated quote', source, i);
          text += source.slice(i + 1, end);
          i = end + 1;
          continue;
        }
        text += ch;
        i++;
        continue;
      }
      if (ch === '}') {
        if (!inBranch) throw new MessageSyntaxError('Unexpected "}"', source, i);
        break;
      }
      if (ch === '#' && inPlural) {
        flush();
        nodes.push({ t: 'pound' });
        i++;
        continue;
      }
      if (ch === '{') {
        flush();
        i++;
        nodes.push(parseArgument());
        continue;
      }
      text += ch;
      i++;
    }
    flush();
    return nodes;
  };

  const skipWs = () => {
    while (i < source.length && /\s/.test(source[i] as string)) i++;
  };
  const readWord = (): string => {
    skipWs();
    const start = i;
    while (i < source.length && !/[\s,{}]/.test(source[i] as string)) i++;
    return source.slice(start, i);
  };
  const expect = (char: string) => {
    skipWs();
    if (source[i] !== char) throw new MessageSyntaxError(`Expected "${char}"`, source, i);
    i++;
  };

  const parseArgument = (): Node => {
    const name = readWord();
    if (!name) throw new MessageSyntaxError('Empty argument', source, i);
    skipWs();
    if (source[i] === '}') {
      i++;
      return { t: 'arg', name };
    }
    expect(',');
    const kind = readWord();
    if (kind === 'number' || kind === 'date' || kind === 'time') {
      skipWs();
      let style: string | undefined;
      if (source[i] === ',') {
        i++;
        style = readWord();
      }
      expect('}');
      return style ? { t: 'fmt', name, kind, style } : { t: 'fmt', name, kind };
    }
    if (kind === 'plural' || kind === 'selectordinal' || kind === 'select') {
      expect(',');
      let offset = 0;
      const options: Record<string, Node[]> = {};
      for (;;) {
        skipWs();
        if (source[i] === '}') {
          i++;
          break;
        }
        const key = readWord();
        if (key.startsWith('offset:')) {
          offset = Number(key.slice(7));
          continue;
        }
        if (!key) throw new MessageSyntaxError('Expected option key', source, i);
        expect('{');
        options[key] = parseNodes(true, kind !== 'select');
        expect('}');
      }
      if (!options.other)
        throw new MessageSyntaxError(`"${kind}" requires an "other" option`, source, i);
      return { t: 'branch', name, kind, offset, options };
    }
    throw new MessageSyntaxError(`Unknown argument type "${kind}"`, source, i);
  };

  const nodes = parseNodes(false, false);
  if (i < source.length) throw new MessageSyntaxError('Unexpected "}"', source, i);
  return nodes;
}

const astCache = new Map<string, Node[]>();
const intlCache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat | Intl.PluralRules>();

function cachedIntl<T extends Intl.NumberFormat | Intl.DateTimeFormat | Intl.PluralRules>(
  key: string,
  make: () => T,
): T {
  let fmt = intlCache.get(key) as T | undefined;
  if (!fmt) {
    fmt = make();
    intlCache.set(key, fmt);
  }
  return fmt;
}

function numberFormat(locale: string, style?: string): Intl.NumberFormat {
  return cachedIntl(`n|${locale}|${style ?? ''}`, () => {
    switch (style) {
      case 'percent':
        return new Intl.NumberFormat(locale, { style: 'percent' });
      case 'integer':
        return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
      case 'compact':
        return new Intl.NumberFormat(locale, { notation: 'compact' });
      default:
        return new Intl.NumberFormat(locale);
    }
  });
}

type DateStyle = 'short' | 'medium' | 'long' | 'full';
const DATE_STYLES = new Set(['short', 'medium', 'long', 'full']);

function dateFormat(locale: string, kind: 'date' | 'time', style?: string, timeZone?: string) {
  const s = (
    style && DATE_STYLES.has(style) ? style : kind === 'date' ? 'medium' : 'short'
  ) as DateStyle;
  return cachedIntl(
    `${kind}|${locale}|${s}|${timeZone ?? ''}`,
    () =>
      new Intl.DateTimeFormat(locale, {
        ...(kind === 'date' ? { dateStyle: s } : { timeStyle: s }),
        ...(timeZone ? { timeZone } : {}),
      }),
  );
}

export type FormatOptions = {
  /** IANA time zone for date/time arguments (defaults to the runtime's). */
  timeZone?: string;
  /** Called when an argument is missing; its return value is rendered. */
  onMissingArgument?: (name: string) => string;
};

function render(
  nodes: Node[],
  locale: string,
  values: MessageValues,
  options: FormatOptions,
  pound?: number,
): string {
  let out = '';
  for (const node of nodes) {
    switch (node.t) {
      case 'text':
        out += node.v;
        break;
      case 'pound':
        out += pound === undefined ? '#' : numberFormat(locale).format(pound);
        break;
      case 'arg': {
        const v = values[node.name];
        if (v === undefined || v === null) {
          out += options.onMissingArgument?.(node.name) ?? `{${node.name}}`;
        } else if (v instanceof Date) {
          out += dateFormat(locale, 'date', undefined, options.timeZone).format(v);
        } else if (typeof v === 'number' || typeof v === 'bigint') {
          out += numberFormat(locale).format(v);
        } else {
          out += String(v);
        }
        break;
      }
      case 'fmt': {
        const v = values[node.name];
        if (v === undefined || v === null) {
          out += options.onMissingArgument?.(node.name) ?? `{${node.name}}`;
        } else if (node.kind === 'number') {
          out += numberFormat(locale, node.style).format(v as number);
        } else {
          const date = v instanceof Date ? v : new Date(v as string | number);
          out += dateFormat(locale, node.kind, node.style, options.timeZone).format(date);
        }
        break;
      }
      case 'branch': {
        const v = values[node.name];
        if (node.kind === 'select') {
          const key = String(v);
          out += render(
            node.options[key] ?? (node.options.other as Node[]),
            locale,
            values,
            options,
            pound,
          );
          break;
        }
        const n = Number(v ?? 0);
        const exact = node.options[`=${n}`];
        if (exact) {
          out += render(exact, locale, values, options, n - node.offset);
          break;
        }
        const rules = cachedIntl(
          `p|${locale}|${node.kind}`,
          () =>
            new Intl.PluralRules(locale, { type: node.kind === 'plural' ? 'cardinal' : 'ordinal' }),
        );
        const category = rules.select(n - node.offset);
        out += render(
          node.options[category] ?? (node.options.other as Node[]),
          locale,
          values,
          options,
          n - node.offset,
        );
        break;
      }
    }
  }
  return out;
}

/** Validate a message's syntax, throwing {@link MessageSyntaxError} if invalid. */
export function compileMessage(source: string): void {
  if (!astCache.has(source)) astCache.set(source, parse(source));
}

/** Format an ICU message for a locale. Compiled ASTs and Intl objects are cached. */
export function formatMessage(
  locale: string,
  source: string,
  values: MessageValues = {},
  options: FormatOptions = {},
): string {
  let ast = astCache.get(source);
  if (!ast) {
    ast = parse(source);
    astCache.set(source, ast);
  }
  return render(ast, locale, values, options);
}
