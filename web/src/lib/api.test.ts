import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRCA1_VCV17677_SUBMISSIONS } from '../test-fixtures/clinvarBrca1';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import {
  clearLookupCache,
  describeOutboundQuery,
  formatLookupAge,
  getCachedLookup,
  getLookupFailure,
  performLookup,
  subscribeLookupCache,
} from './api';

const [submission] = BRCA1_VCV17677_SUBMISSIONS;

describe('performLookup', () => {
  beforeEach(() => {
    clearLookupCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearLookupCache();
  });

  it('posts JSON body with optional build and no-store cache mode and returns ok response', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        source: 'ClinGen Allele Registry',
        fetched_on: '2026-12-21',
        data: [{ title: 'CA024770', detail: 'NM_000540.3:c.7354C>T', identity: REAL_RYR1_CASE.identity }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await performLookup('registry', '19-38500636-C-T', 'GRCh38');
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/registry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '19-38500636-C-T', build: 'GRCh38' }),
      cache: 'no-store',
      signal: undefined,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data[0]!.title).toBe('CA024770');
    }
  });

  it('refuses the whole answer when one record has another shape, instead of showing part of it', async () => {
    const complete = { title: 'SCV000212010', detail: 'Pathogenic', submission };
    const textOnly = { title: 'SCV000271320', detail: 'Pathogenic' };
    const answer = { ok: true, source: 'ClinVar', fetched_on: '2026-12-21', data: [complete, textOnly] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => answer }));
    const result = await performLookup('clinvar', '17677');
    expect(result).toEqual({ ok: false, message: 'ClinVar returned an unexpected response shape.' });
    expect(getCachedLookup('clinvar', '17677')).toBeNull();
  });

  it('returns explicit failure on server ok:false or network error and never caches failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        json: async () => ({ ok: false, message: 'Upstream timeout' }),
      }),
    );
    const serverErr = await performLookup('clinvar', '65979');
    expect(serverErr).toEqual({ ok: false, message: 'Upstream timeout' });
    expect(getCachedLookup('clinvar', '65979')).toBeNull();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const netErr = await performLookup('clingen', 'RYR1');
    expect(netErr.ok).toBe(false);
    expect(getCachedLookup('clingen', 'RYR1')).toBeNull();
    if (!netErr.ok) {
      expect(netErr.message).toMatch(/failed/i);
      expect(netErr.message).not.toMatch(/nothing found/i);
    }
  });

  it('says what to do when the lookup service does not answer', async () => {
    const unreadable = (status: number) => ({
      ok: false,
      status,
      json: async () => {
        throw new SyntaxError('not JSON');
      },
    });
    const noAnswer = [
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
      vi.fn().mockResolvedValue(unreadable(500)),
      vi.fn().mockResolvedValue(unreadable(502)),
      vi.fn().mockResolvedValue(unreadable(504)),
    ];
    for (const fetchMock of noAnswer) {
      vi.stubGlobal('fetch', fetchMock);
      const result = await performLookup('clingen', 'RYR1');
      expect(result).toEqual({
        ok: false,
        message:
          'ClinGen Gene-Disease Validity lookup failed: the lookup service is not reachable. ' +
          'Nothing was looked up and your case is unchanged. Try again. ' +
          '(Developers: start it with cargo run -p classivar-api.)',
      });
    }

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(unreadable(404)));
    const other = await performLookup('clingen', 'RYR1');
    expect(!other.ok && other.message).toMatch(/HTTP 404 \(unreadable response\)/);
  });

  it('names the HTTP status when an answer has no usable message, and remembers the failure', async () => {
    const answers: [unknown, string][] = [
      [null, 'ClinVar lookup failed with HTTP 418.'],
      ['text', 'ClinVar lookup failed with HTTP 418.'],
      [{ ok: 'yes' }, 'ClinVar lookup failed with HTTP 418.'],
      [{ ok: false, message: ' ' }, 'ClinVar lookup failed with HTTP 418.'],
      [{ ok: false, message: 7 }, 'ClinVar lookup failed with HTTP 418.'],
      [{ ok: true, source: 'ClinVar', data: [] }, 'ClinVar returned an unexpected response shape.'],
      [{ ok: true, fetched_on: '2026-12-21', data: [] }, 'ClinVar returned an unexpected response shape.'],
    ];
    const listener = vi.fn();
    const unsubscribe = subscribeLookupCache(listener);
    for (const [payload, message] of answers) {
      clearLookupCache();
      listener.mockClear();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 418, json: async () => payload }));
      expect(await performLookup('clinvar', '65979')).toEqual({ ok: false, message });
      expect(getLookupFailure('clinvar', '65979')).toBe(message);
      expect(listener).toHaveBeenCalledOnce();
    }
    unsubscribe();
  });

  it('forgets an earlier failure after a complete answer, and asks for a gene in capitals', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await performLookup('clingen', 'ryr1');
    expect(getLookupFailure('clingen', 'RYR1')).not.toBeNull();
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ ok: true, source: 'ClinGen', fetched_on: '2026-12-21', data: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    await performLookup('clingen', ' ryr1 ');
    expect((fetchMock.mock.calls[0]![1] as { body: string }).body).toBe('{"query":"RYR1"}');
    expect(getLookupFailure('clingen', 'RYR1')).toBeNull();
  });

  it('reuses in-memory results by provider and exact query/build, supports refresh, and notifies subscribers', async () => {
    let callCount = 0;
    const fetchMock = vi.fn().mockImplementation(async () => {
      callCount += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'ClinVar',
          fetched_on: '2026-12-21',
          data: [{ title: `Submission #${callCount}`, detail: 'Pathogenic', submission }],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const listener = vi.fn();
    const unsub = subscribeLookupCache(listener);

    const first = await performLookup('clinvar', ' 17677 ', undefined, undefined, { nowMs: 1_000 });
    const cached = await performLookup('clinvar', '17677', undefined, undefined, { nowMs: 5_000 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first).toEqual(cached);
    expect(getCachedLookup('clinvar', '17677')?.retrievedAtMs).toBe(1_000);
    expect(listener).toHaveBeenCalledTimes(1);

    // Different exact query or build does not hit cache.
    await performLookup('clinvar', '65979', undefined, undefined, { nowMs: 6_000 });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Explicit refresh bypasses cache and updates timestamp/payload.
    const refreshed = await performLookup('clinvar', '17677', undefined, undefined, {
      bypassCache: true,
      nowMs: 120_000,
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(refreshed.ok && refreshed.data[0]!.title).toBe('Submission #3');
    expect(getCachedLookup('clinvar', '17677')?.retrievedAtMs).toBe(120_000);

    // Never persisted to web storage.
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    unsub();
  });

  it('formats lookup age and describes exact outbound provider values', () => {
    expect(formatLookupAge(10_000, 15_000)).toBe('Just now');
    expect(formatLookupAge(0, 65_000)).toBe('1 min ago');
    expect(formatLookupAge(0, 7_200_000)).toBe('2 hr ago');

    const desc = describeOutboundQuery('clinvar', '17677');
    expect(desc.provider).toBe('ClinVar');
    expect(desc.value).toBe('17677');
    expect(desc.summary).toMatch(/17677/);
    expect(desc.summary).toMatch(/ClinVar/);
  });

  it('evicts the least-recently-used cached entries beyond MAX_LOOKUP_CACHE_ENTRIES', async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init: { body: string }) => {
      const { query } = JSON.parse(init.body) as { query: string };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'ClinVar',
          fetched_on: '2026-12-21',
          data: [{ title: query, detail: 'ok', submission }],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    for (let i = 1; i <= 64; i += 1) {
      await performLookup('clinvar', String(i));
    }
    // Touch entry 1 so entry 2 becomes least recently used.
    expect(getCachedLookup('clinvar', '1')).not.toBeNull();
    await performLookup('clinvar', '65');

    expect(getCachedLookup('clinvar', '1')).not.toBeNull();
    expect(getCachedLookup('clinvar', '2')).toBeNull();
    expect(getCachedLookup('clinvar', '65')).not.toBeNull();
  });

  it('does not record a request as failed when it was stopped while its answer arrived', async () => {
    const controller = new AbortController();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        controller.abort();
        throw new DOMException('stopped', 'AbortError');
      },
    }));
    await expect(performLookup('clinvar', '65979', undefined, controller.signal)).rejects.toThrow();
    expect(getLookupFailure('clinvar', '65979')).toBeNull();
  });

  it('records a request that ended by itself, also when the browser calls that "aborted"', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('ended', 'AbortError')));
    const answer = await performLookup('clinvar', '65979', undefined, new AbortController().signal);
    expect(answer.ok).toBe(false);
    expect(getLookupFailure('clinvar', '65979')).not.toBeNull();
  });
});
