import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLookupCache } from '../../lib/api';
import { ALT_RYR1_IDENTITY, BRCA1_IDENTITY, EMPTY_ASSESSMENT, EMPTY_CASE } from '../../test-fixtures/variantIntake';
import type { CaseFile } from '../../lib/types';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { VariantStep } from './VariantStep';

function Harness({
  initial,
  onCaseChange,
}: {
  initial: CaseFile;
  onCaseChange?: (next: CaseFile) => void;
}) {
  const [caseFile, setCaseFile] = useState(initial);
  return (
    <VariantStep
      caseFile={caseFile}
      assessment={EMPTY_ASSESSMENT}
      onChange={(next) => {
        setCaseFile(next);
        onCaseChange?.(next);
      }}
      onGoTo={vi.fn()}
    />
  );
}

describe('VariantStep Phase 3 intake', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearLookupCache();
    vi.restoreAllMocks();
  });

  it('recognizes notation live with transcript, protein, gene suggestion, and never guesses build', async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ ...EMPTY_CASE, variant: 'NM_000540.3(RYR1):c.7354C>T (p.Arg2452Trp)' }} />);

    expect(screen.queryByText('Entered')).toBeNull();
    expect(screen.getByText('Transcript HGVS')).toBeInTheDocument();
    expect(screen.getByText('NM_000540.3')).toBeInTheDocument();
    expect(screen.getByText('p.Arg2452Trp')).toBeInTheDocument();
    expect(screen.getByText(/Suggested gene/i)).toBeInTheDocument();
    expect(screen.queryByText(/Optional offline check/i)).not.toBeInTheDocument();

    const input = screen.getByLabelText(/variant coordinate/i);
    await user.clear(input);
    await user.type(input, 'Chr12(GRCh38):g.111263815T>C');
    expect(document.getElementById('btn-build-GRCh38')).toHaveAttribute('aria-pressed', 'true');
    expect(document.getElementById('btn-build-GRCh37')).toHaveAttribute('aria-pressed', 'false');

    await user.clear(input);
    await user.type(input, '19-38500636-C-T');
    expect(screen.getByText('Genomic position')).toBeInTheDocument();
    expect(screen.getByText(/which genome build is this position on/i)).toBeInTheDocument();
    expect(document.getElementById('btn-build-GRCh38')).toHaveAttribute('aria-pressed', 'false');
    expect(document.getElementById('btn-build-GRCh37')).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows ambiguity notice and searchable choices for multi-allelic rsID lookups without auto-selecting', async () => {
    const user = userEvent.setup();
    const onCaseChange = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'ClinGen Allele Registry',
          fetched_on: '2026-12-21',
          data: [
            { title: 'CA024770', detail: 'NM_000540.3:c.7354C>T', identity: REAL_RYR1_CASE.identity },
            { title: 'CA2335053349', detail: 'NM_000540.3:c.7354C=', identity: ALT_RYR1_IDENTITY },
          ],
        }),
      }),
    );

    render(<Harness initial={{ ...EMPTY_CASE, variant: 'rs118192124' }} onCaseChange={onCaseChange} />);
    await user.click(document.getElementById('btn-lookup-registry')!);

    expect(await screen.findByText(/multiple matching alleles/i)).toBeInTheDocument();
    expect(onCaseChange).not.toHaveBeenCalled();
    expect(document.getElementById('btn-lookup-action-registry-0')).toBeNull();

    const filter = screen.getByLabelText(/filter variant choices/i);
    await user.type(filter, 'Arg2452=');
    expect(screen.getByText('NP_000531.2:p.Arg2452=')).toBeInTheDocument();
    expect(screen.queryByText('NP_000531.2:p.Arg2452Trp')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm NM_000540.3:c.7354C= · CA2335053349' }));
    expect(onCaseChange).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'NM_000540.3:c.7354C=',
        identity: expect.objectContaining({ allele_id: 'CA2335053349' }),
      }),
    );
    expect(screen.getAllByText('Confirmed').length).toBeGreaterThanOrEqual(1);
  });

  it('prevents carrying evidence between variants and requires explicit confirmation before clearing', async () => {
    const user = userEvent.setup();
    const onCaseChange = vi.fn();
    render(<Harness initial={{ ...REAL_RYR1_CASE, comparison_record: 1 }} onCaseChange={onCaseChange} />);

    const input = screen.getByLabelText(/variant coordinate/i);
    await user.clear(input);
    await user.type(input, 'NM_007294.4(BRCA1):c.5266dup');

    expect(onCaseChange).not.toHaveBeenCalled();
    expect(screen.getByText(/cannot carry existing evidence/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /keep current variant/i }));
    expect(input).toHaveValue(REAL_RYR1_CASE.variant);
    expect(onCaseChange).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, 'NM_007294.4(BRCA1):c.5266dup');
    await user.click(screen.getByRole('button', { name: /switch variant & clear evidence/i }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await user.click(document.getElementById('btn-confirm-cancel')!);
    expect(onCaseChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /switch variant & clear evidence/i }));
    await user.click(document.getElementById('btn-confirm-proceed')!);

    expect(onCaseChange).toHaveBeenCalledTimes(1);
    const next = onCaseChange.mock.calls[0]![0] as CaseFile;
    expect(next.variant).toBe('NM_007294.4(BRCA1):c.5266dup');
    expect(next.identity).toBeNull();
    expect(next.today).toEqual([]);
    expect(next.records).toEqual([]);
    expect(next.comparison_record).toBeUndefined();
    expect(next.review).toBeUndefined();
  });

  it('requires explicit confirmation when changing a confirmed allele on a case with evidence', async () => {
    const user = userEvent.setup();
    const onCaseChange = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'ClinGen Allele Registry',
          fetched_on: '2026-12-21',
          data: [{ title: 'CA003404', detail: 'NM_007294.4:c.5266dup', identity: BRCA1_IDENTITY }],
        }),
      }),
    );

    render(<Harness initial={REAL_RYR1_CASE} onCaseChange={onCaseChange} />);
    const input = screen.getByLabelText(/variant coordinate/i);
    await user.clear(input);
    await user.type(input, 'CA003404');
    await user.click(document.getElementById('btn-lookup-registry')!);
    await user.click(await screen.findByRole('button', { name: /use this identity/i }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(onCaseChange).not.toHaveBeenCalled();

    await user.click(document.getElementById('btn-confirm-proceed')!);
    expect(onCaseChange).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'NM_007294.4:c.5266dup',
        gene: 'BRCA1',
        gene_decision: 'not_decided',
        today: [],
        records: [],
        identity: expect.objectContaining({ allele_id: 'CA003404' }),
      }),
    );
  });

  it('ignores delayed lookup results after the variant query changes', async () => {
    const user = userEvent.setup();
    let resolveFirst!: (value: unknown) => void;
    const firstPromise = new Promise((resolve) => {
      resolveFirst = resolve;
    });
    vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(firstPromise));

    render(<Harness initial={{ ...EMPTY_CASE, variant: 'CA024770' }} />);
    await user.click(document.getElementById('btn-lookup-registry')!);

    const input = screen.getByLabelText(/variant coordinate/i);
    await user.clear(input);
    await user.type(input, 'CA003404');

    resolveFirst({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        source: 'ClinGen Allele Registry',
        fetched_on: '2026-12-21',
        data: [
          { title: 'CA024770', detail: 'NM_000540.3:c.7354C>T', identity: REAL_RYR1_CASE.identity },
          { title: 'CA2335053349', detail: 'NM_000540.3:c.7354C=', identity: ALT_RYR1_IDENTITY },
        ],
      }),
    });

    await waitFor(() => {
      expect(screen.queryByText(/multiple matching alleles/i)).not.toBeInTheDocument();
      expect(screen.queryByText('NP_000531.2:p.Arg2452Trp')).not.toBeInTheDocument();
    });
  });

  it('supports retry after failure and syncs cleanly when reopening another case', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('network down'))
      .mockResolvedValueOnce({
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

    const onChange = vi.fn();
    const { rerender } = render(
      <VariantStep
        caseFile={{ ...EMPTY_CASE, variant: 'CA024770' }}
        assessment={EMPTY_ASSESSMENT}
        onChange={onChange}
        onGoTo={vi.fn()}
      />,
    );

    await user.click(document.getElementById('btn-lookup-registry')!);
    expect(
      await screen.findByText(/lookup failed — results could not be retrieved/i),
    ).toBeInTheDocument();

    await user.click(document.getElementById('btn-retry-registry')!);
    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({ identity: expect.objectContaining({ allele_id: 'CA024770' }) }),
      );
    });

    rerender(
      <VariantStep
        caseFile={{ ...EMPTY_CASE, variant: 'NM_007294.4:c.5266dup', identity: null }}
        assessment={EMPTY_ASSESSMENT}
        onChange={onChange}
        onGoTo={vi.fn()}
      />,
    );
    expect(screen.getByLabelText(/variant coordinate/i)).toHaveValue('NM_007294.4:c.5266dup');
    expect(screen.queryByText('Entered')).toBeNull();
  });

  it('keeps recent variants opt-in and clearable', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'ClinGen Allele Registry',
          fetched_on: '2026-12-21',
          data: [{ title: 'CA024770', detail: 'NM_000540.3:c.7354C>T', identity: REAL_RYR1_CASE.identity }],
        }),
      }),
    );

    render(<Harness initial={{ ...EMPTY_CASE, variant: 'CA024770' }} />);
    const optIn = screen.getByLabelText(/save recent inputs/i);
    expect(optIn).not.toBeChecked();

    await user.click(document.getElementById('btn-lookup-registry')!);
    expect(await screen.findByText('Checked variant identity')).toBeInTheDocument();
    expect(window.localStorage.getItem('classivar.recentInputs.v1')).toBeNull();

    await user.click(optIn);
    expect(optIn).toBeChecked();
    await user.click(document.getElementById('btn-lookup-registry')!);
    expect(await screen.findByRole('button', { name: /NM_000540\.3:c\.7354C>T/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /clear recent inputs/i }));
    expect(screen.queryByRole('button', { name: /NM_000540\.3:c\.7354C>T/i })).not.toBeInTheDocument();
  });

  it('preserves gene_decision when editing variant notation without changing the gene', async () => {
    const user = userEvent.setup();
    const onCaseChange = vi.fn();
    render(
      <Harness
        initial={{ ...EMPTY_CASE, variant: 'CA024770', gene: 'RYR1', gene_decision: 'established' }}
        onCaseChange={onCaseChange}
      />,
    );
    const input = screen.getByLabelText(/variant coordinate/i);
    await user.type(input, 'x');
    expect(onCaseChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ variant: 'CA024770x', gene: 'RYR1', gene_decision: 'established' }),
    );
  });

  it('aborts an in-flight registry lookup on unmount without calling onChange', async () => {
    const user = userEvent.setup();
    let capturedSignal: AbortSignal | undefined;
    let resolveLookup!: (value: unknown) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init?: { signal?: AbortSignal }) => {
        capturedSignal = init?.signal;
        return new Promise((resolve) => {
          resolveLookup = resolve;
        });
      }),
    );

    const onChange = vi.fn();
    const { unmount } = render(
      <VariantStep
        caseFile={{ ...EMPTY_CASE, variant: 'CA024770' }}
        assessment={EMPTY_ASSESSMENT}
        onChange={onChange}
        onGoTo={vi.fn()}
      />,
    );

    await user.click(document.getElementById('btn-lookup-registry')!);
    expect(capturedSignal?.aborted).toBe(false);
    unmount();
    expect(capturedSignal?.aborted).toBe(true);

    resolveLookup({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        source: 'ClinGen Allele Registry',
        fetched_on: '2026-12-22',
        data: [{ title: 'CA024770', detail: 'NM_000540.3:c.7354C>T', identity: REAL_RYR1_CASE.identity }],
      }),
    });
    await Promise.resolve();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('requires confirmation and removes BA1 before clearing a checked variant identity', async () => {
    const user = userEvent.setup();
    const onCaseChange = vi.fn();
    render(
      <Harness
        initial={{
          ...REAL_RYR1_CASE,
          today: [{ code: 'BA1', strength: 'stand_alone' }],
        }}
        onCaseChange={onCaseChange}
      />,
    );
    await user.click(document.getElementById('btn-clear-identity')!);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(onCaseChange).not.toHaveBeenCalled();

    await user.click(document.getElementById('btn-confirm-cancel')!);
    expect(onCaseChange).not.toHaveBeenCalled();

    await user.click(document.getElementById('btn-clear-identity')!);
    await user.click(document.getElementById('btn-confirm-proceed')!);
    expect(onCaseChange).toHaveBeenCalledWith(
      expect.objectContaining({ identity: null, today: [] }),
    );
  });

  it('auto-confirms a single unambiguous match with no prior evidence, fills gene, and prefetches public sources', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      const provider = url.split('/').pop() ?? '';
      if (provider === 'registry') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            source: 'ClinGen Allele Registry',
            fetched_on: '2026-12-22',
            data: [{ title: 'CA024770', detail: 'NM_000540.3:c.7354C>T', identity: REAL_RYR1_CASE.identity }],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, source: provider, fetched_on: '2026-12-22', data: [] }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const onCaseChange = vi.fn();
    render(<Harness initial={{ ...EMPTY_CASE, variant: 'CA024770' }} onCaseChange={onCaseChange} />);
    await user.click(document.getElementById('btn-lookup-registry')!);

    expect(await screen.findByText('NP_000531.2:p.Arg2452Trp')).toBeInTheDocument();
    expect(onCaseChange).toHaveBeenCalledWith(
      expect.objectContaining({
        gene: 'RYR1',
        identity: expect.objectContaining({ allele_id: 'CA024770' }),
      }),
    );
    await waitFor(() => {
      const called = fetchMock.mock.calls.map(([u]) => String(u).split('/').pop());
      expect(called).toEqual(expect.arrayContaining(['clingen', 'g2p', 'panelapp-uk', 'panelapp-au', 'cspec', 'gnomad', 'protvar', 'vep']));
    });
  });

  it('lists real changes first and keeps an unchanged allele in a closed section', async () => {
    const user = userEvent.setup();
    const onCaseChange = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'ClinGen Allele Registry',
          fetched_on: '2026-12-21',
          data: [
            { title: 'CA2335053349', detail: 'NM_000540.3:c.7354C=', identity: ALT_RYR1_IDENTITY },
            { title: 'CA024770', detail: 'NM_000540.3:c.7354C>T', identity: REAL_RYR1_CASE.identity },
          ],
        }),
      }),
    );
    render(<Harness initial={{ ...EMPTY_CASE, variant: 'rs118192124' }} onCaseChange={onCaseChange} />);
    await user.click(document.getElementById('btn-lookup-registry')!);

    const summary = await screen.findByText('No change from the reference (1)');
    const details = summary.closest('details')!;
    expect(details).not.toHaveAttribute('open');
    const changed = screen.getByRole('button', { name: 'Confirm NM_000540.3:c.7354C>T · CA024770' });
    expect(details).not.toContainElement(changed);
    expect(changed.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(details).toContainElement(document.getElementById('btn-confirm-candidate-1'));
    expect(onCaseChange).not.toHaveBeenCalled();
  });

  it('shows the message for an unusable notation once, also after Check', async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ ...EMPTY_CASE, variant: 'p.Arg2452Trp' }} />);
    expect(screen.getAllByText(/a protein change alone is not enough/i)).toHaveLength(1);

    await user.click(document.getElementById('btn-lookup-registry')!);
    expect(screen.getAllByText(/a protein change alone is not enough/i)).toHaveLength(1);

    await user.type(screen.getByLabelText(/variant coordinate/i), 'x');
    // Editing brings the message back beside the field; the one from Check is gone.
    const messages = screen.getAllByText(/a protein change alone is not enough/i);
    expect(messages).toHaveLength(1);
    expect(messages[0]!.closest('[aria-live]')).not.toBeNull();
  });
});
