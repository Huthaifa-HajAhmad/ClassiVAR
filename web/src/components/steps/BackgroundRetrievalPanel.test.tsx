import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { LookupItem } from '../../generated/lookup';
import { clearLookupCache, performLookup } from '../../lib/api';
import { clingenItem } from '../../test-fixtures/lookupItems';
import { BackgroundRetrievalPanel } from './BackgroundRetrievalPanel';

const RYR1_SNV = 'NC_000019.10:g.38500636C>T';
const byId = (id: string) => document.getElementById(id);
const answer = (data: LookupItem[]) => ({
  ok: true,
  status: 200,
  json: async () => ({ ok: true, source: 'Public source', fetched_on: '2026-12-22', data }),
});
const statusLine = () => [...document.querySelectorAll('.status-chip')].map((chip) => chip.textContent);

beforeEach(() => {
  clearLookupCache();
  vi.restoreAllMocks();
});

afterEach(() => vi.unstubAllGlobals());

it('names every source and says which ones cannot be asked', () => {
  render(<BackgroundRetrievalPanel hgvsQuery="" clinvarId="" gene="" />);
  expect(statusLine()).toEqual(
    ['gnomAD v4.1', 'ProtVar', 'REVEL & SpliceAI', 'ClinVar', 'ClinGen', 'G2P', 'PanelApp UK', 'PanelApp AU', 'CSPEC'].map(
      (name) => `${name}Not available for this variant`,
    ),
  );
  expect(byId('btn-background-retrieve')).toBeNull();
  expect(byId('btn-background-refresh-all')).toBeNull();
});

it('counts one missing source in the singular and offers the refresh once an answer is held', async () => {
  const one = clingenItem('RYR1-related myopathy', 'MONDO:0100150', 'autosomal_dominant');
  vi.stubGlobal('fetch', vi.fn(async (url: string) => answer(url.endsWith('/cspec') ? [] : url.endsWith('/clingen') ? [one] : [one, one])));
  for (const source of ['clingen', 'g2p', 'panelapp-uk', 'panelapp-au'] as const) await performLookup(source, 'RYR1');
  render(<BackgroundRetrievalPanel hgvsQuery="" clinvarId="" gene="RYR1" />);
  expect(byId('btn-background-retrieve')).toHaveTextContent('Fetch 1 public source');
  expect(byId('btn-background-retrieve')).not.toHaveTextContent('sources');
  expect(byId('btn-background-refresh-all')).toBeEnabled();
  expect(statusLine()).toEqual(expect.arrayContaining(['ClinGen1 record', 'G2P2 records', 'CSPECNot checked yet']));

  await userEvent.click(byId('btn-background-retrieve')!);
  await waitFor(() => expect(byId('btn-background-retrieve')).toBeNull());
  expect(byId('btn-background-refresh-all')).toBeEnabled();
});

it('locks both buttons while a source is asked', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer([])));
  await performLookup('clingen', 'RYR1');
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  render(<BackgroundRetrievalPanel hgvsQuery={RYR1_SNV} clinvarId="65979" gene="RYR1" />);
  expect(byId('btn-background-retrieve')).toHaveTextContent('Fetch 8 public sources');
  await userEvent.click(byId('btn-background-retrieve')!);
  expect(byId('btn-background-retrieve')).toHaveTextContent('Fetching…');
  expect(byId('btn-background-retrieve')).toBeDisabled();
  expect(byId('btn-background-refresh-all')).toBeDisabled();
  expect(statusLine()).toEqual(expect.arrayContaining(['gnomAD v4.1Checking…', 'ClinGen0 records']));
});

it('asks every source again on "Refresh all", also those that already answered', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer([])));
  await performLookup('clingen', 'RYR1');
  const again = vi.fn<(url: string) => Promise<unknown>>(async () => answer([]));
  vi.stubGlobal('fetch', again);
  render(<BackgroundRetrievalPanel hgvsQuery="" clinvarId="" gene="RYR1" />);
  await userEvent.click(byId('btn-background-refresh-all')!);
  await waitFor(() => expect(again).toHaveBeenCalledTimes(5));
  expect(again.mock.calls.some(([url]) => url.endsWith('/clingen'))).toBe(true);
});

it('says what failed and offers a retry for that source only', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('/g2p')) throw new TypeError('down');
    return answer([]);
  }));
  render(<BackgroundRetrievalPanel hgvsQuery="" clinvarId="" gene="RYR1" />);
  await userEvent.click(byId('btn-background-retrieve')!);
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent(/G2P|Gene2Phenotype/);
  expect(document.querySelectorAll('.status-chip.failed')).toHaveLength(1);
  expect(alert).toContainElement(byId('btn-bg-retry-g2p'));
  expect(statusLine()).toContain('G2PFailed');

  const again = vi.fn<(url: string) => Promise<unknown>>(async () => answer([]));
  vi.stubGlobal('fetch', again);
  await userEvent.click(byId('btn-bg-retry-g2p')!);
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(again.mock.calls.map(([url]) => url)).toEqual([expect.stringMatching(/\/g2p$/)]);
});
