import { useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scoreItem } from '../test-fixtures/lookupItems';
import { clearLookupCache, performLookup } from '../lib/api';
import { LookupCard } from './LookupCard';

function stubItems(data: unknown[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, source: 'Public Source', fetched_on: '2026-12-22', data }),
    }),
  );
}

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
          source: 'gnomAD v4.1',
          fetched_on: '2026-12-21',
          data: [scoreItem(`CADD · run ${count}`, 'cadd', 22.6)],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    // Pre-populate exact query in memory cache (e.g. from background retrieval).
    await performLookup('gnomad', 'NC_000019.10:g.38500636C>T');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    render(
      <LookupCard
        id="gnomad"
        endpoint="gnomad"
        query="NC_000019.10:g.38500636C>T"
        buttonLabel="Check gnomAD v4.1"
        emptyText="No annotations."
        actionLabel="Keep"
        disabledActionLabel="Kept"
        isActionDisabled={() => true}
        onAction={vi.fn()}
        predictionTool="revel"
      />,
    );

    // Immediately displays cached result with a score badge and no duplicate privacy banner.
    expect(screen.getByText('CADD · run 1')).toBeInTheDocument();
    expect(document.querySelector('.code-chip.neutral')).toHaveTextContent('PHRED 22.6');
    expect(screen.getByText(/Just now/i)).toBeInTheDocument();
    expect(screen.queryByText(/Privacy notice:/i)).toBeNull();
    expect(screen.getByRole('button', { name: /^kept$/i })).toHaveAttribute('aria-disabled', 'true');
    // Once results are loaded, show only Refresh (no duplicate side-by-side Check button).
    expect(document.getElementById('btn-refresh-gnomad')).toBeInTheDocument();
    expect(document.getElementById('btn-lookup-gnomad')).toBeNull();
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

  it('keeps a failed refresh visible when another lookup finishes', async () => {
    const user = userEvent.setup();
    stubItems([]);
    render(<LookupCard id="vep" endpoint="vep" query="NC_000019.10:g.38500636C>T" buttonLabel="Check" emptyText="None." />);
    await user.click(document.getElementById('btn-lookup-vep')!);
    await screen.findByText(/0 records/i);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network down')));
    await user.click(document.getElementById('btn-refresh-vep')!);
    await screen.findByText(/results could not be retrieved/i);

    stubItems([]);
    await act(() => performLookup('clingen', 'RYR1'));
    expect(screen.getByText(/results could not be retrieved/i)).toBeInTheDocument();
  });

  it('shows a failed refresh that another part of the page asked for, also after the page is opened again', async () => {
    const query = 'NC_000019.10:g.38500636C>T';
    const card = <LookupCard id="vep" endpoint="vep" query={query} buttonLabel="Check" emptyText="None." />;
    stubItems([]);
    await performLookup('vep', query);
    const { unmount } = render(card);
    expect(screen.getByText(/0 records/i)).toBeInTheDocument();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network down')));
    await act(() => performLookup('vep', query, undefined, undefined, { bypassCache: true }));
    expect(screen.getByText(/results could not be retrieved/i)).toBeInTheDocument();
    expect(screen.queryByText(/0 records/i)).not.toBeInTheDocument();

    unmount();
    render(card);
    expect(screen.getByText(/results could not be retrieved/i)).toBeInTheDocument();

    stubItems([]);
    await act(() => performLookup('vep', query, undefined, undefined, { bypassCache: true }));
    expect(screen.queryByText(/results could not be retrieved/i)).not.toBeInTheDocument();
    expect(screen.getByText(/0 records/i)).toBeInTheDocument();
  });

  it.each([
    ['here', undefined, 1],
    ['only in the list above', true, 0],
  ])('shows a failure that another part of the page met: %s', async (_, failureShownAbove, times) => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network down')));
    await performLookup('g2p', 'RYR1');
    render(
      <LookupCard id="g2p" endpoint="g2p" query="RYR1" buttonLabel="Check" emptyText="None." failureShownAbove={failureShownAbove} />,
    );
    expect(screen.queryAllByText(/results could not be retrieved/i)).toHaveLength(times);
  });

  it('does not show the failure of one query beside another query', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network down')));
    const card = (gene: string) => (
      <LookupCard id="clingen" endpoint="clingen" query={gene} buttonLabel="Check" emptyText="None." />
    );
    const { rerender } = render(card('RYR1'));
    await user.click(document.getElementById('btn-lookup-clingen')!);
    await screen.findByText(/results could not be retrieved/i);
    rerender(card('PKP2'));
    expect(screen.queryByText(/results could not be retrieved/i)).not.toBeInTheDocument();
  });

  it('lists results as rows in one box and confirms a kept result beside it', async () => {
    const user = userEvent.setup();
    stubItems([scoreItem('CADD (ProtVar)', 'cadd', 22.6)]);
    function Harness() {
      const [kept, setKept] = useState(false);
      return (
        <LookupCard
          id="protvar"
          endpoint="protvar"
          query="NC_000019.10:g.38500636C>T"
          buttonLabel="Check ProtVar"
          emptyText="No annotations."
          actionLabel="Keep as observation"
          predictionTool="revel"
          isActionDisabled={() => kept}
          onAction={() => {
            setKept(true);
            return { ok: true, message: 'Kept in Observations.' };
          }}
        />
      );
    }
    render(<Harness />);
    await user.click(document.getElementById('btn-lookup-protvar')!);
    await screen.findByText('CADD (ProtVar)');
    expect(document.querySelectorAll('.cv-card, .cv-sunken')).toHaveLength(1);
    expect(screen.getByText(/No calibrated cut-off in the loaded rules/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Keep as observation' }));
    expect(screen.getByRole('button', { name: 'Kept' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Kept in Observations.')).toHaveAttribute('role', 'status');
  });

  it('leaves out a score that another source already gave with the same value', async () => {
    const user = userEvent.setup();
    const query = 'NC_000019.10:g.38500636C>T';
    stubItems([scoreItem('REVEL (gnomAD v4.1)', 'revel', 0.828)]);
    await performLookup('gnomad', query);
    stubItems([scoreItem('REVEL (Ensembl VEP)', 'revel', 0.828)]);
    const card = (tool: string | null) => (
      <LookupCard
        id="vep"
        endpoint="vep"
        query={query}
        buttonLabel="Check VEP"
        emptyText="None."
        sameScoresAs="gnomad"
        predictionTool={tool}
      />
    );
    const { rerender } = render(card(null));
    await user.click(document.getElementById('btn-lookup-vep')!);
    expect(await screen.findByText('REVEL (Ensembl VEP)')).toBeInTheDocument();
    expect(screen.queryByText(/same value/), 'agreement is told only after the choice').not.toBeInTheDocument();

    rerender(card('revel'));
    expect(await screen.findByText('REVEL: same value as gnomAD above.')).toBeInTheDocument();
    expect(screen.queryByText('REVEL (Ensembl VEP)')).not.toBeInTheDocument();
    expect(screen.queryByText('None.')).not.toBeInTheDocument();
  });
});
