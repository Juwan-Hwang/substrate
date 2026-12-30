import { afterEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ breakNodeCrypto: false }));

vi.mock('node:crypto', async () => {
  const actual = await vi.importActual<typeof import('node:crypto')>('node:crypto');
  return {
    ...actual,
    createHash: (alg: string) => {
      if (h.breakNodeCrypto) throw new Error('node:crypto unavailable');
      return actual.createHash(alg);
    },
  };
});

import {
  base64UrlDecode,
  base64UrlEncode,
  hmacSha256,
  sha256Hex,
  timingSafeEqualBytes,
  timingSafeEqualStrings,
  verifyHmacSha256,
} from '../crypto';

afterEach(() => {
  h.breakNodeCrypto = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('timingSafeEqualBytes', () => {
  it('compares equal-length arrays and rejects length mismatches', () => {
    expect(timingSafeEqualBytes(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(timingSafeEqualBytes(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(timingSafeEqualBytes(new Uint8Array([1]), new Uint8Array([1, 0]))).toBe(false);
    expect(timingSafeEqualBytes(new Uint8Array(), new Uint8Array())).toBe(true);
  });
});

describe('timingSafeEqualStrings', () => {
  it('compares strings of any length via digests', () => {
    expect(timingSafeEqualStrings('secret', 'secret')).toBe(true);
    expect(timingSafeEqualStrings('secret', 'secreT')).toBe(false);
    expect(timingSafeEqualStrings('short', 'a much longer string')).toBe(false);
  });

  it('rejects non-string input', () => {
    expect(timingSafeEqualStrings(1 as unknown as string, '1')).toBe(false);
    expect(timingSafeEqualStrings('1', undefined as unknown as string)).toBe(false);
  });

  it('falls back to byte comparison when node:crypto is unavailable', () => {
    h.breakNodeCrypto = true;
    expect(timingSafeEqualStrings('héllo', 'héllo')).toBe(true);
    expect(timingSafeEqualStrings('héllo', 'hello')).toBe(false);
  });
});

describe('sha256Hex', () => {
  it('returns the hex digest', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('base64url', () => {
  const samples: Array<[string, string]> = [
    ['', ''],
    ['f', 'Zg'],
    ['fo', 'Zm8'],
    ['foo', 'Zm9v'],
    ['\u00ff\u00fe?>', 'w7_Dvj8-'],
    ['日本語', '5pel5pys6Kqe'],
  ];

  it.each(samples)('encodes and decodes %j with Buffer', (plain, encoded) => {
    expect(base64UrlEncode(plain)).toBe(encoded);
    expect(base64UrlDecode(encoded)).toBe(plain);
    expect(base64UrlEncode(new TextEncoder().encode(plain))).toBe(encoded);
  });

  it.each(samples)('encodes and decodes %j without Buffer (edge runtimes)', (plain, encoded) => {
    vi.stubGlobal('Buffer', undefined);
    expect(base64UrlEncode(plain)).toBe(encoded);
    expect(base64UrlEncode(new TextEncoder().encode(plain))).toBe(encoded);
    expect(base64UrlDecode(encoded)).toBe(plain);
  });
});

describe('HMAC-SHA256', () => {
  it('produces a stable base64url signature (RFC 4231 test case 2)', async () => {
    const sig = await hmacSha256('Jefe', 'what do ya want for nothing?');
    expect(Buffer.from(sig, 'base64url').toString('hex')).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    );
  });

  it('verifies matching signatures and rejects tampering', async () => {
    const sig = await hmacSha256('k', 'payload');
    expect(await verifyHmacSha256('k', 'payload', sig)).toBe(true);
    expect(await verifyHmacSha256('k', 'payload!', sig)).toBe(false);
    expect(await verifyHmacSha256('other', 'payload', sig)).toBe(false);
  });

  it('returns false when signing throws', async () => {
    vi.spyOn(crypto.subtle, 'importKey').mockRejectedValueOnce(new Error('no subtle'));
    expect(await verifyHmacSha256('k', 'd', 'sig')).toBe(false);
  });
});
