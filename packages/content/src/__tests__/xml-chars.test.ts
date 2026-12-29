import { describe, expect, it } from 'vitest';
import { escapeXml, stripXmlControlChars } from '../syndication';

describe('stripXmlControlChars', () => {
  it('removes C0 controls but keeps tab, LF and CR', () => {
    expect(stripXmlControlChars('a\u0000b\u0008c\td\ne\rf\u001F')).toBe('abc\td\ne\rf');
  });

  it('removes unpaired surrogates and non-characters, keeps valid pairs', () => {
    expect(stripXmlControlChars('x\uD800y\uDC00z\uFFFE')).toBe('xyz');
    expect(stripXmlControlChars('emoji 😀')).toBe('emoji 😀');
  });

  it('escapes markup after stripping', () => {
    expect(escapeXml('<a href="x">\u0001&</a>')).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;',
    );
  });
});
