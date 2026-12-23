import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLookupCache, performLookup } from '../lib/api';
import { LookupCard } from './LookupCard';

describe('LookupCard', () => {
  beforeEach(() => {
    clearLookupCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('reuses exact-query memory cache, shows age, and supports explicit refresh', async () => {
    const user = userEvent.setup();
    let count = 0;
    const fetchMock = vi.fn().mockImplementation(async () => {
      count += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'MyVariant.info',
          fetched_on: '2026-12-21',
          data: [{ title: `CADD · run ${count}`, detail: 'PHRED 22.6' }],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    // Pre-populate exact query in memory cache (e.g. from background retrieval).
    await performLookup('myvariant', 'NC_000019.10:g.38500636C>T');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    render(
      <LookupCard
        id="myvariant"
        endpoint="myvariant"
        query="NC_000019.10:g.38500636C>T"
        buttonLabel="Check MyVariant.info"
        emptyText="No annotations."
        actionLabel="Keep"
        disabledActionLabel="Kept"
        isActionDisabled={() => true}
        onAction={vi.fn()}
      />,
    );

    // Immediately displays cached result with colored score badge and no duplicate privacy banner.
    expect(screen.getByText('CADD · run 1')).toBeInTheDocument();
    expect(document.querySelector('.code-chip.panel-amber')).toHaveTextContent('PHRED 22.6');
    expect(screen.getByText(/Just now/i)).toBeInTheDocument();
    expect(screen.queryByText(/Privacy notice:/i)).toBeNull();
    expect(screen.getByRole('button', { name: /^kept$/i })).toBeDisabled();
    // Once results are loaded, show only Refresh (no duplicate side-by-side Check button).
    expect(document.getElementById('btn-refresh-myvariant')).toBeInTheDocument();
    expect(document.getElementById('btn-lookup-myvariant')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Explicit Refresh bypasses cache and updates result.
    await user.click(screen.getByRole('button', { name: /^refresh$/i }));
    await waitFor(() => {
      expect(screen.getByText('CADD · run 2')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('distinguishes failed lookup from empty response and allows retry', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('network down'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'Ensembl VEP',
          fetched_on: '2026-12-21',
          data: [],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <LookupCard
        id="vep"
        endpoint="vep"
        query="NC_000019.10:g.38500636C>T"
        buttonLabel="Check Ensembl VEP"
        emptyText="Ensembl VEP returned no transcript consequences."
      />,
    );

    await user.click(document.getElementById('btn-lookup-vep')!);
    expect(
      await screen.findByText(/Lookup failed — results could not be retrieved/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/no transcript consequences/i)).not.toBeInTheDocument();

    await user.click(document.getElementById('btn-retry-vep')!);
    expect(await screen.findByText(/no transcript consequences/i)).toBeInTheDocument();
    expect(screen.getByText(/0 records/i)).toBeInTheDocument();
  });
});
