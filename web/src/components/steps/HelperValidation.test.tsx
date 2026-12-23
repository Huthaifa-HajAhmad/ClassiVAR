import { describe, expect, it } from 'vitest';
import {
  firstError,
  parseOptionalCount,
  parseOptionalNumber,
  readSafely,
  SAFE_COUNT_MAX,
  U32_MAX,
} from './HelperValidation';

describe('HelperValidation', () => {
  it('parses empty, finite decimal, and scientific numbers and rejects malformed or non-finite input', () => {
    expect(parseOptionalNumber('', 'Score')).toEqual({ ok: true, value: null });
    expect(parseOptionalNumber('   ', 'Score')).toEqual({ ok: true, value: null });
    expect(parseOptionalNumber('-0', 'Score')).toEqual({ ok: true, value: 0 });
    expect(parseOptionalNumber('.5', 'Score')).toEqual({ ok: true, value: 0.5 });
    expect(parseOptionalNumber('5.', 'Score')).toEqual({ ok: true, value: 5 });
    expect(parseOptionalNumber('1e-5', 'Frequency', { min: 0, max: 1 })).toEqual({
      ok: true,
      value: 1e-5,
    });

    for (const bad of ['abc', 'NaN', 'Infinity', '-Infinity', '0x10', '1_000', '1e999', '2px']) {
      const res = parseOptionalNumber(bad, 'Score', { example: '0.85' });
      expect(res.ok, `expected "${bad}" to fail`).toBe(false);
    }
  });

  it('enforces inclusive and exclusive numeric ranges', () => {
    expect(parseOptionalNumber('0', 'AF', { min: 0, max: 1 }).ok).toBe(true);
    expect(parseOptionalNumber('1', 'AF', { min: 0, max: 1 }).ok).toBe(true);
    expect(parseOptionalNumber('-0.01', 'AF', { min: 0, max: 1 }).ok).toBe(false);
    expect(parseOptionalNumber('1.01', 'AF', { min: 0, max: 1 }).ok).toBe(false);

    expect(parseOptionalNumber('0', 'Prevalence', { min: 0, max: 1, exclusiveMin: true }).ok).toBe(
      false,
    );
    expect(
      parseOptionalNumber('0.002', 'Prevalence', { min: 0, max: 1, exclusiveMin: true }).ok,
    ).toBe(true);
    expect(parseOptionalNumber('1', 'Prevalence', { min: 0, max: 1, exclusiveMin: true }).ok).toBe(
      true,
    );

    expect(parseOptionalNumber('-1', 'OddsPath', { min: 0 }).ok).toBe(false);
    expect(parseOptionalNumber('0', 'OddsPath', { min: 0 }).ok).toBe(true);
  });

  it('parses exact whole counts within u32 and safe-u64 limits and rejects fractions or overflow', () => {
    expect(parseOptionalCount('', 'Count')).toEqual({ ok: true, value: null });
    expect(parseOptionalCount('0', 'Count')).toEqual({ ok: true, value: 0 });
    expect(parseOptionalCount(String(U32_MAX), 'Count')).toEqual({ ok: true, value: U32_MAX });
    expect(parseOptionalCount(String(U32_MAX + 1), 'Count').ok).toBe(false);

    expect(parseOptionalCount(String(SAFE_COUNT_MAX), 'Alleles', { max: SAFE_COUNT_MAX })).toEqual({
      ok: true,
      value: SAFE_COUNT_MAX,
    });
    expect(parseOptionalCount(String(SAFE_COUNT_MAX + 1), 'Alleles', { max: SAFE_COUNT_MAX }).ok).toBe(
      false,
    );
    expect(parseOptionalCount('0', 'Variants', { min: 1 }).ok).toBe(false);

    for (const bad of ['1.5', '2.0', '-1', '1e2', '+3', '0x2', 'abc', '999999999999999999999999']) {
      expect(parseOptionalCount(bad, 'Count').ok, `expected "${bad}" to fail`).toBe(false);
    }
  });

  it('returns the first validation error and catches thrown reader errors', () => {
    expect(firstError([{ ok: true, value: 1 }, { ok: false, error: 'bad' }])).toBe('bad');
    expect(firstError([{ ok: true, value: 1 }])).toBeNull();
    expect(readSafely(() => 42)).toEqual({ ok: true, value: 42 });
    const caught = readSafely(() => {
      throw new Error('wasm rejected value');
    });
    expect(caught.ok).toBe(false);
    if (!caught.ok) expect(caught.error).toContain('wasm rejected value');
  });
});
