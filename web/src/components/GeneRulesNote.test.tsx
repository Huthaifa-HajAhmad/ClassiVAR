import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLookupCache, performLookup } from '../lib/api';
import type { LookupItem } from '../lib/types';
import { GeneRulesNote } from './GeneRulesNote';

function answerWith(data: LookupItem[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, source: 'ClinGen CSPEC', fetched_on: '2026-12-21', data }),
    }),
  );
}

describe('GeneRulesNote', () => {
  beforeEach(() => clearLookupCache());
  afterEach(() => vi.unstubAllGlobals());

  it('says that ClassiVAR does not apply the gene-specific rules ClinGen has', async () => {
    answerWith([{ title: 'RYR1 rules', detail: 'Released', url: 'https://cspec.genome.network/cspec/ui/svi/' }]);
    await performLookup('cspec', 'RYR1');
    render(<GeneRulesNote gene="ryr1" />);
    expect(screen.getByRole('note')).toHaveTextContent('ClinGen has gene-specific rules for RYR1.');
    expect(screen.getByRole('note')).toHaveTextContent('does not apply them by itself');
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://cspec.genome.network/cspec/ui/svi/');
  });

  it('stays silent when ClinGen has none or was not asked', async () => {
    const { rerender } = render(<GeneRulesNote gene="RYR1" />);
    expect(screen.queryByRole('note')).toBeNull();
    answerWith([]);
    await performLookup('cspec', 'RYR1');
    rerender(<GeneRulesNote gene="RYR1" />);
    expect(screen.queryByRole('note')).toBeNull();
  });
});
