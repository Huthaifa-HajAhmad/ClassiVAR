import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LookupItem } from '../../generated/lookup';
import { clingenItem, g2pItem, panelItem } from '../../test-fixtures/lookupItems';
import { clearLookupCache, performLookup } from '../../lib/api';
import type { CaseFile } from '../../lib/types';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { EMPTY_ASSESSMENT } from '../../test-fixtures/variantIntake';
import { ConditionStep } from './ConditionStep';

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

    await user.click(screen.getByRole('button', { name: 'Use condition' }));
    expect(screen.getByLabelText(/^condition name$/i)).toHaveValue('RYR1-related myopathy');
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
                clingenItem('RYR1-related myopathy', 'MONDO:0100150', 'autosomal_recessive'),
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
          clingenItem('RYR1-related myopathy', 'MONDO:0100150', 'autosomal_recessive'),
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
        const byProvider: Record<string, LookupItem[]> = {
          clingen: [clingenItem('Genetic DEE', 'MONDO:0100062', 'autosomal_dominant')],
          g2p: [g2pItem('CUX2-related DEE', 'autosomal_dominant')],
          'panelapp-uk': [panelItem('Early onset epilepsy', 'autosomal_recessive')],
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
    // The sources disagree, so each mode is offered once, naming its sources.
    expect(screen.getAllByRole('button', { name: /^Autosomal dominant ·/i })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^Autosomal recessive ·/i })).toBeInTheDocument();
    expect(document.getElementById('btn-gene-link-not_decided')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(/These services rate the gene/i)).not.toBeInTheDocument();
  });
});

describe('ConditionStep layout and wording', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearLookupCache();
    vi.restoreAllMocks();
  });

  const BLANK: CaseFile = { ...REAL_RYR1_CASE, condition: null, records: [], gene_decision: 'not_decided' };

  function stubSources(byProvider: Record<string, LookupItem[]>) {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: url.split('/').pop(),
          fetched_on: '2026-12-22',
          data: byProvider[url.split('/').pop() ?? ''] ?? [],
        }),
      })),
    );
  }

  const before = (first: Element, second: Element) =>
    Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('asks about the gene link after the condition and inheritance, and shows that it is open', () => {
    render(<Harness initial={BLANK} />);
    const gene = screen.getByLabelText(/^gene symbol$/i);
    const name = screen.getByLabelText(/^condition name$/i);
    const inheritance = screen.getByRole('group', { name: 'Mode of inheritance' });
    const question = screen.getByRole('heading', { name: 'Does this gene cause this condition?' });
    expect(before(gene, name)).toBe(true);
    expect(before(name, inheritance)).toBe(true);
    expect(before(inheritance, question)).toBe(true);
    expect(screen.getByText('Still open')).toBeInTheDocument();
    expect(screen.getByText(/the points do not change/i)).toBeInTheDocument();
    expect(screen.getByText(/standard id for a disease name/i)).toBeInTheDocument();
    for (const word of ['Autosomal dominant', 'Autosomal recessive', 'X-linked', 'Semidominant', 'Mitochondrial', 'Unknown']) {
      expect(screen.getByRole('button', { name: word })).toHaveTextContent(word);
    }
  });

  it('shows the current answer once the curator gives one', async () => {
    const user = userEvent.setup();
    render(<Harness initial={BLANK} />);
    await user.click(screen.getByRole('button', { name: 'Doubtful' }));
    expect(screen.queryByText('Still open')).not.toBeInTheDocument();
    expect(screen.getByText(/current answer: doubtful/i)).toBeInTheDocument();
  });

  it('offers one action per curation, says what it fills, and points to the open question', async () => {
    const user = userEvent.setup();
    stubSources({ clingen: [clingenItem('RYR1-related myopathy', 'MONDO:0100150', 'autosomal_recessive')] });
    await performLookup('clingen', 'RYR1');
    render(<Harness initial={BLANK} />);

    expect(screen.queryByRole('button', { name: /use mondo/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /use autosomal/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Mode of inheritance:')).not.toBeInTheDocument();
    expect(screen.getByText(/fills in the condition name, MONDO:0100150 and autosomal recessive/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Use condition' }));
    const status = screen.getByText(/condition set to RYR1-related myopathy/i);
    expect(status).toHaveTextContent('Does this gene cause this condition?');
    expect(status.closest('[data-area="evidence"]')).not.toBeNull();
    expect(document.getElementById('btn-gene-link-not_decided')).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Established' }));
    expect(screen.getByText(/condition set to RYR1-related myopathy/i)).not.toHaveTextContent('Next:');
  });

  it('marks only the curation that was used, also when another has the same condition with other inheritance', async () => {
    const user = userEvent.setup();
    stubSources({
      clingen: [
        clingenItem('RYR1-related myopathy', 'MONDO:0100150', 'autosomal_recessive'),
        clingenItem('RYR1-related myopathy', 'MONDO:0100150', 'autosomal_dominant'),
      ],
    });
    await performLookup('clingen', 'RYR1');
    render(<Harness initial={BLANK} />);

    const [first] = screen.getAllByRole('button', { name: 'Use condition' });
    await user.click(first!);
    expect(screen.getAllByRole('button', { name: 'In use' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Use condition' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'In use' })).toHaveFocus();
  });

  it('says next to the question that a changed condition reset the answer', async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ ...BLANK, gene_decision: 'established' }} />);
    await user.type(screen.getByLabelText(/^condition name$/i), 'M');
    const status = screen.getByText(/reset to Not decided/);
    expect(status).toHaveAttribute('role', 'status');
    expect(status).toHaveAttribute('data-area', 'condition');
  });

  it('offers PanelApp inheritance only where the panel lists one', async () => {
    const user = userEvent.setup();
    stubSources({
      'panelapp-uk': [panelItem('Malignant hyperthermia', 'autosomal_dominant'), panelItem('Myopathy panel', 'unknown')],
    });
    await performLookup('panelapp-uk', 'RYR1');
    render(<Harness initial={BLANK} />);
    await user.click(document.getElementById('btn-gene-src-panelapp-uk')!);

    expect(document.getElementById('btn-lookup-action-panelapp-uk-0')).toBeEnabled();
    expect(screen.getByText('Myopathy panel')).toBeInTheDocument();
    expect(document.getElementById('btn-lookup-action-panelapp-uk-1')).toBeNull();
  });

  it('names the ClinGen gene rules tab and warns there that they are not applied', async () => {
    const user = userEvent.setup();
    stubSources({ cspec: [{ title: 'RYR1 rules', detail: 'Released', url: 'https://cspec.genome.network/cspec/ui/svi/' }] });
    await performLookup('cspec', 'RYR1');
    render(<Harness initial={BLANK} />);
    const tab = screen.getByRole('tab', { name: /^ClinGen gene rules/ });
    await user.click(tab);
    expect(screen.getByText(/ClinGen has gene-specific rules for RYR1/)).toBeInTheDocument();
  });
});
