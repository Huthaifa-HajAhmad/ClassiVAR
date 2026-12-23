import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLookupCache, performLookup } from '../../lib/api';
import type { Assessment, CaseFile } from '../../lib/types';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { ConditionStep } from './ConditionStep';

const EMPTY_ASSESSMENT: Assessment = {
  status: 'UNVERIFIED rules v0.15.1-draft',
  points: 0,
  classification: null,
  reasons: [],
  items: [],
  warnings: [],
};

function Harness({
  initial,
  onCaseChange,
}: {
  initial: CaseFile;
  onCaseChange?: (next: CaseFile) => void;
}) {
  const [caseFile, setCaseFile] = useState(initial);
  return (
    <ConditionStep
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

describe('ConditionStep Phase 3 intake', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearLookupCache();
    vi.restoreAllMocks();
  });

  it('suggests gene from identity while preserving explicit edits, and offers searchable report suggestions', async () => {
    const user = userEvent.setup();
    const onCaseChange = vi.fn();
    render(
      <Harness
        initial={{
          ...REAL_RYR1_CASE,
          gene: 'MYH7',
          condition: { name: 'Custom myopathy', inheritance: 'autosomal_recessive' },
          gene_decision: 'not_decided',
        }}
        onCaseChange={onCaseChange}
      />,
    );

    expect(screen.getByLabelText(/^gene symbol$/i)).toHaveValue('MYH7');
    await user.click(screen.getByRole('button', { name: /use gene ryr1/i }));
    expect(screen.getByLabelText(/^gene symbol$/i)).toHaveValue('RYR1');

    const filter = screen.getByLabelText(/filter condition suggestions/i);
    await user.type(filter, '0100150');
    expect(screen.getByText('RYR1-related myopathy')).toBeInTheDocument();
    expect(screen.queryByText(/malignant hyperthermia, susceptibility to, 1/i)).not.toBeInTheDocument();

    // Applying only MONDO preserves explicit custom condition name and AR inheritance.
    await user.click(screen.getByRole('button', { name: /use mondo:0100150/i }));
    expect(screen.getByLabelText(/^condition name$/i)).toHaveValue('Custom myopathy');
    expect(screen.getByLabelText(/mondo condition identifier/i)).toHaveValue('MONDO:0100150');
    expect(document.getElementById('btn-inh-autosomal_recessive')).toHaveAttribute('aria-pressed', 'true');
  });

  it('retrieves sourced condition and inheritance choices from ClinGen without auto-deciding gene link', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'ClinGen Gene-Disease Validity',
          fetched_on: '2026-12-21',
          data: url.endsWith('/clingen')
            ? [
                {
                  title: 'RYR1-related myopathy',
                  detail: 'Definitive · AR · MONDO:0100150 · Congenital Myopathies GCEP · 2026-01-10',
                },
              ]
            : [],
        }),
      })),
    );

    render(
      <Harness
        initial={{
          ...REAL_RYR1_CASE,
          condition: null,
          records: [],
          gene_decision: 'not_decided',
        }}
      />,
    );

    await user.click(document.getElementById('btn-lookup-clingen')!);
    expect(await screen.findByText(/Curations \(1\)/i)).toBeInTheDocument();
    await user.click(document.getElementById('btn-gene-src-curations')!);
    expect(
      (await screen.findAllByText(/ClinGen Gene-Disease Validity \(2026-12-21\)/i)).length,
    ).toBeGreaterThanOrEqual(1);

    await user.click(document.getElementById('btn-use-condition-suggestion-0')!);
    expect(screen.getByLabelText(/^condition name$/i)).toHaveValue('RYR1-related myopathy');
    expect(screen.getByLabelText(/mondo condition identifier/i)).toHaveValue('MONDO:0100150');
    expect(document.getElementById('btn-inh-autosomal_recessive')).toHaveAttribute('aria-pressed', 'true');
    // Must never auto-set gene_decision without explicit curator click
    expect(document.getElementById('btn-gene-link-not_decided')).toHaveAttribute('aria-pressed', 'true');
  });

  it('ignores delayed gene lookup responses after the gene symbol changes', async () => {
    const user = userEvent.setup();
    let resolveLookup!: (value: unknown) => void;
    const deferred = new Promise((resolve) => {
      resolveLookup = resolve;
    });
    vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(deferred));

    render(
      <Harness
        initial={{
          ...REAL_RYR1_CASE,
          records: [],
          condition: null,
        }}
      />,
    );

    await user.click(document.getElementById('btn-lookup-clingen')!);
    const geneInput = screen.getByLabelText(/^gene symbol$/i);
    await user.clear(geneInput);
    await user.type(geneInput, 'BRCA1');

    resolveLookup({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        source: 'ClinGen Gene-Disease Validity',
        fetched_on: '2026-12-21',
        data: [
          {
            title: 'RYR1-related myopathy',
            detail: 'Definitive · AR · MONDO:0100150 · Congenital Myopathies GCEP · 2026-01-10',
          },
        ],
      }),
    });

    await waitFor(() => {
      expect(screen.queryByText(/RYR1-related myopathy/i)).not.toBeInTheDocument();
    });
  });

  it('clears dependent decisions when inputs change and restores unanswered fields on reopen', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <ConditionStep
        caseFile={{ ...REAL_RYR1_CASE, comparison_record: 1 }}
        assessment={EMPTY_ASSESSMENT}
        onChange={onChange}
        onGoTo={vi.fn()}
      />,
    );

    expect(screen.getByLabelText(/mondo condition identifier/i)).toHaveValue('MONDO:0100150');
    await user.type(screen.getByLabelText(/^condition name$/i), 'X');
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        gene_decision: 'not_decided',
        condition: expect.objectContaining({ name: 'RYR1-related myopathyX' }),
      }),
    );
    expect(screen.getByLabelText(/mondo condition identifier/i)).toHaveValue('');

    // Reopening a case with a different MONDO and unanswered decisions restores them cleanly.
    rerender(
      <ConditionStep
        caseFile={{
          ...REAL_RYR1_CASE,
          gene_decision: 'not_decided',
          condition: {
            name: 'malignant hyperthermia, susceptibility to, 1',
            mondo: 'MONDO:0007783',
            inheritance: 'unknown',
          },
        }}
        assessment={EMPTY_ASSESSMENT}
        onChange={onChange}
        onGoTo={vi.fn()}
      />,
    );

    expect(screen.getByLabelText(/mondo condition identifier/i)).toHaveValue('MONDO:0007783');
    expect(document.getElementById('btn-inh-unknown')).toHaveAttribute('aria-pressed', 'true');
    expect(document.getElementById('btn-gene-link-not_decided')).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps recent genes and conditions opt-in and clearable', async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initial={{
          ...REAL_RYR1_CASE,
          gene: '',
          condition: null,
          records: REAL_RYR1_CASE.records,
        }}
      />,
    );

    const optIn = screen.getByLabelText(/save recent inputs/i);
    expect(optIn).not.toBeChecked();

    await user.click(document.getElementById('btn-use-condition-suggestion-0')!);
    expect(window.localStorage.getItem('classivar.recentInputs.v1')).toBeNull();

    await user.click(optIn);
    await user.click(document.getElementById('btn-use-condition-suggestion-1')!);
    expect(window.localStorage.getItem('classivar.recentInputs.v1')).toContain('MONDO:0100150');

    await user.click(screen.getByRole('button', { name: /clear recent inputs/i }));
    expect(window.localStorage.getItem('classivar.recentInputs.v1')).toBeNull();
  });

  it('supports keyboard ArrowRight, End and Home navigation across gene evidence tabs', async () => {
    const user = userEvent.setup();
    render(
      <ConditionStep
        caseFile={{ ...REAL_RYR1_CASE, records: [] }}
        assessment={EMPTY_ASSESSMENT}
        onChange={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );

    const firstTab = document.getElementById('btn-gene-src-curations')!;
    firstTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(document.getElementById('btn-gene-src-clingen')).toHaveAttribute('aria-selected', 'true');
    expect(document.getElementById('btn-gene-src-clingen')).toHaveFocus();
    expect(document.getElementById('gene-evidence-tabpanel')).toHaveAttribute(
      'aria-labelledby',
      'btn-gene-src-clingen',
    );

    await user.keyboard('{End}');
    expect(document.getElementById('btn-gene-src-cspec')).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Home}');
    expect(firstTab).toHaveAttribute('aria-selected', 'true');
  });

  it('records recent genes on blur rather than storing every typed prefix', async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initial={{
          ...REAL_RYR1_CASE,
          gene: '',
          condition: null,
          records: [],
        }}
      />,
    );
    await user.click(screen.getByLabelText(/save recent inputs/i));
    const geneInput = screen.getByLabelText(/^gene symbol$/i);
    await user.type(geneInput, 'BRCA1');
    expect(window.localStorage.getItem('classivar.recentInputs.v1') ?? '').not.toContain('"BRC"');
    await user.tab();
    const stored = JSON.parse(window.localStorage.getItem('classivar.recentInputs.v1') || '{}');
    expect(stored.genes).toEqual(['BRCA1']);
  });

  it('immediately aggregates prefetched gene cache entries on mount with tab counts and no redundant disclaimer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        const provider = url.split('/').pop() ?? '';
        const byProvider: Record<string, Array<{ title: string; detail: string; disease_id?: string }>> = {
          clingen: [{ title: 'Genetic DEE', detail: 'Moderate · AD · MONDO:0100062 · Epilepsy GCEP · 2023-05-16', disease_id: 'MONDO:0100062' }],
          g2p: [{ title: 'CUX2-related DEE', detail: 'strong · monoallelic_autosomal · undetermined' }],
          'panelapp-uk': [{ title: 'Early onset epilepsy', detail: 'v9.1 · green (high) · MONOALLELIC' }],
        };
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, source: provider, fetched_on: '2026-12-22', data: byProvider[provider] ?? [] }),
        };
      }),
    );

    await performLookup('clingen', 'CUX2');
    await performLookup('g2p', 'CUX2');
    await performLookup('panelapp-uk', 'CUX2');

    render(
      <Harness
        initial={{
          ...REAL_RYR1_CASE,
          gene: 'CUX2',
          condition: null,
          records: [],
          gene_decision: 'not_decided',
        }}
      />,
    );

    expect(screen.getByText('Genetic DEE')).toBeInTheDocument();
    expect(screen.getByText('CUX2-related DEE')).toBeInTheDocument();
    expect(screen.getByText(/Curations \(2\)/i)).toBeInTheDocument();
    expect(screen.getByText(/ClinGen validity \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Gene2Phenotype \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/PanelApp England \(1\)/i)).toBeInTheDocument();
    // Never render both aggregated curations AND raw ClinGen LookupCard simultaneously.
    expect(document.getElementById('lookup-card-clingen')).toBeNull();
    // Duplicate AD inheritance suggestions are grouped into one button citing all sources.
    expect(screen.getAllByRole('button', { name: /^Autosomal dominant \(AD\)/i })).toHaveLength(1);
    expect(document.getElementById('btn-gene-link-not_decided')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(/These services rate the gene/i)).not.toBeInTheDocument();
  });
});
