import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { frequencyItem, scoreItem } from '../../test-fixtures/lookupItems';
import { clearLookupCache, performLookup } from '../../lib/api';
import type { CaseFile } from '../../lib/types';
import initWasm from '../../pkg/classivar_wasm.js';
import { engineBytes } from '../../test-fixtures/engineBytes';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { EMPTY_ASSESSMENT } from '../../test-fixtures/variantIntake';
import { EvidenceStep } from './EvidenceStep';

describe('EvidenceStep public source retrieval, ProtVar/gnomAD, and empty states', () => {
  beforeAll(async () => {
    await initWasm({ module_or_path: await engineBytes() });
  });

  beforeEach(() => {
    clearLookupCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('retrieves public sources in one click without a consent checkbox, handles per-source retry, and shows ProtVar + gnomAD v4.1', async () => {
    const user = userEvent.setup();
    let vepCalls = 0;
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/vep')) {
        vepCalls += 1;
        if (vepCalls === 1) throw new TypeError('VEP unreachable');
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            source: 'Ensembl VEP',
            fetched_on: '2026-12-22',
            data: [scoreItem('REVEL (Ensembl VEP)', 'revel', 0.828, 'RYR1 NM_000540.3: score 0.828')],
          }),
        };
      }
      if (url.endsWith('/gnomad')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            source: 'gnomAD v4.1',
            fetched_on: '2026-12-22',
            data: [frequencyItem('gnomAD v4.1 exomes', 6.843e-7, '1 of 1461264 alleles')],
          }),
        };
      }
      if (url.endsWith('/protvar')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            source: 'EMBL-EBI ProtVar',
            fetched_on: '2026-12-22',
            data: [scoreItem('AlphaMissense (ProtVar)', 'alphamissense', 0.9916, '0.9916 (PATHOGENIC)')],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, source: 'Public Source', fetched_on: '2026-12-22', data: [] }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <EvidenceStep
        caseFile={{ ...REAL_RYR1_CASE, records: [] }}
        assessment={EMPTY_ASSESSMENT}
        onChange={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );

    // Zero automatic requests on mount, and no unnecessary consent checkbox wall.
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.getElementById('chk-background-consent')).toBeNull();
    expect(document.getElementById('btn-background-retrieve')).not.toBeDisabled();

    await user.click(document.getElementById('btn-background-retrieve')!);
    expect(await screen.findByText('gnomAD v4.1 exomes')).toBeInTheDocument();
    expect(await screen.findByText('AlphaMissense (ProtVar)')).toBeInTheDocument();
    expect(await screen.findByText(/Ensembl VEP.*lookup failed/i)).toBeInTheDocument();

    await user.click(document.getElementById('btn-bg-retry-vep')!);
    await waitFor(() => {
      expect(screen.getByText('REVEL (Ensembl VEP)')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /dbNSFP/i })).toHaveAttribute(
      'href',
      'https://query.dbnsfp.org/variant/19-38500636-C-T',
    );

    await user.click(document.getElementById('btn-toggle-source-coverage')!);
    expect(screen.getByText(/All of Us Research Program Data Browser/i)).toBeInTheDocument();
    expect(screen.getByText(/dbNSFP \(query\.dbnsfp\.org\)/i)).toBeInTheDocument();
  });

  it('hides every score until one tool is chosen, then reads only that tool as evidence', async () => {
    const user = userEvent.setup();
    const data = [
      scoreItem('REVEL (gnomAD v4.1)', 'revel', 0.828),
      scoreItem('SpliceAI (gnomAD v4.1)', 'spliceai', 0.25),
      frequencyItem('gnomAD v4.1 exomes', 6.843e-7, '1 of 1461264 alleles'),
    ];
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, source: 'gnomAD v4.1', fetched_on: '2026-12-25', data }),
    }));
    await performLookup('gnomad', REAL_RYR1_CASE.identity!.grch38!);
    function Harness() {
      const [caseFile, setCaseFile] = useState<CaseFile>({ ...REAL_RYR1_CASE, records: [] });
      return <EvidenceStep caseFile={caseFile} assessment={EMPTY_ASSESSMENT} onChange={setCaseFile} onGoTo={vi.fn()} />;
    }
    render(<Harness />);

    expect(screen.getByText('REVEL (gnomAD v4.1)')).toBeInTheDocument();
    expect(screen.getAllByText(/hidden until you choose one prediction tool/)).toHaveLength(2);
    expect(screen.queryByText(/0\.828|0\.25|PP3 (Supporting|Moderate)/)).not.toBeInTheDocument();
    // Keeping a hidden score as an observation would show it.
    expect(screen.getAllByRole('button', { name: 'Keep as observation' })).toHaveLength(1);

    await user.selectOptions(screen.getByLabelText('Prediction tool'), 'revel');
    expect(screen.queryByText(/0\.828/), 'a look through the list chooses nothing').not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Use this tool' }));
    expect(screen.getByText('PP3 Moderate')).toBeInTheDocument();
    expect(screen.getByText('Δ 0.25')).toHaveClass('neutral');
    expect(screen.getAllByRole('button', { name: 'Keep as observation' })).toHaveLength(3);
  });

  it('shows distinct empty states for Observations and Lab reports instead of open blank forms', () => {
    const caseFile: CaseFile = {
      ...REAL_RYR1_CASE,
      records: [],
      review: { decisions: {}, facts: {}, observations: [] },
      identity: { ...REAL_RYR1_CASE.identity!, clinvar_variation: null },
    };
    render(
      <EvidenceStep
        caseFile={caseFile}
        assessment={EMPTY_ASSESSMENT}
        onChange={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );

    expect(document.querySelectorAll('.empty-state').length).toBeGreaterThanOrEqual(2);
    expect(document.getElementById('obs-finding')).toBeNull();
    expect(document.getElementById('lab-name-input')).toBeNull();
    expect(screen.getByText(/No ClinVar variation ID was reported/i)).toBeInTheDocument();
    expect(document.getElementById('btn-show-clinvar-lookup')).toBeInTheDocument();
  });

  it('offers gnomAD but not ProtVar for a small indel, and tags observations on HGVS mismatch', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn().mockReturnValue(null);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'gnomAD v4.1',
          fetched_on: '2026-12-22',
          data: [frequencyItem('gnomAD v4.1 exomes', 0.002, '2 of 1000 alleles')],
        }),
      }),
    );

    render(
      <EvidenceStep
        caseFile={{ ...REAL_RYR1_CASE, records: [] }}
        assessment={EMPTY_ASSESSMENT}
        onChange={onChange}
        onGoTo={vi.fn()}
      />,
    );

    const hgvsInput = document.getElementById('evidence-hgvs-input')!;
    await user.clear(hgvsInput);
    await user.type(hgvsInput, 'NC_000017.11:g.43057065dup');
    const statuses = [...document.querySelectorAll('#background-retrieval-section .status-chip')].map((chip) => chip.textContent);
    expect(statuses.slice(0, 3)).toEqual(['gnomAD v4.1Ready', 'ProtVar—', 'REVEL & SpliceAIReady']);
    expect(document.getElementById('btn-lookup-protvar')).toBeNull();
    expect(screen.getByText(/ProtVar covers single-base changes only/i)).toBeInTheDocument();

    await user.clear(hgvsInput);
    await user.type(hgvsInput, 'NC_000012.12:g.111263815T>C');
    expect(document.getElementById('btn-lookup-protvar')).toBeInTheDocument();
    expect(screen.getByText(/Queried HGVS differs from this case/i)).toBeInTheDocument();

    await user.click(document.getElementById('btn-lookup-gnomad')!);
    await user.click(await screen.findByRole('button', { name: /keep as observation/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        review: expect.objectContaining({
          observations: expect.arrayContaining([
            expect.objectContaining({
              finding: expect.stringContaining('[Query NC_000012.12:g.111263815T>C] gnomAD v4.1 exomes'),
            }),
          ]),
        }),
      }),
    );
  });
});
