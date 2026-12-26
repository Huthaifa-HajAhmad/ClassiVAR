import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LookupItem } from '../../generated/lookup';
import { clearLookupCache, performLookup } from '../../lib/api';
import { RECENT_DATA_KEY, RECENT_OPT_IN_KEY } from '../../lib/recentInputs';
import type { CaseFile } from '../../lib/types';
import { clingenItem, panelItem } from '../../test-fixtures/lookupItems';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { EMPTY_ASSESSMENT } from '../../test-fixtures/variantIntake';
import { ConditionStep } from './ConditionStep';

const MYOPATHY = { name: 'RYR1-related myopathy', mondo: 'MONDO:0100150', inheritance: 'unknown' as const };
/** A gene, but no condition and no reports to suggest one. */
const GENE_ONLY: CaseFile = { ...REAL_RYR1_CASE, records: [], condition: null, gene_decision: 'not_decided' };
const DECIDED: CaseFile = { ...GENE_ONLY, condition: MYOPATHY, gene_decision: 'established' };

const byId = (id: string) => document.getElementById(id)!;
const answer = (source: string, data: LookupItem[]) => ({
  ok: true,
  status: 200,
  json: async () => ({ ok: true, source, fetched_on: '2026-12-21', data }),
});

function open(initial: CaseFile) {
  const onChange = vi.fn();
  function Page() {
    const [caseFile, setCaseFile] = useState(initial);
    return (
      <ConditionStep
        caseFile={caseFile}
        assessment={EMPTY_ASSESSMENT}
        onChange={(next) => {
          setCaseFile(next);
          onChange(next);
        }}
        onGoTo={vi.fn()}
      />
    );
  }
  render(<Page />);
  const latest = () => onChange.mock.lastCall![0] as CaseFile;
  return { user: userEvent.setup(), onChange, latest };
}

afterEach(() => vi.unstubAllGlobals());
beforeEach(() => {
  window.localStorage.clear();
  clearLookupCache();
  vi.restoreAllMocks();
});

describe('editing the condition', () => {
  it('keeps an unfinished MONDO id on the page but not in the case', async () => {
    const { user, latest } = open(GENE_ONLY);
    const box = screen.getByLabelText(/mondo condition identifier/i);
    await user.type(box, 'mondo:010015');
    expect(box).toHaveValue('mondo:010015');
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/Incomplete IDs are not saved/)).toBeInTheDocument();
    expect(latest().condition).toBeNull();

    await user.type(box, '0');
    expect(latest().condition).toEqual({ name: '', mondo: 'MONDO:0100150', inheritance: 'unknown' });
    expect(box).toHaveValue('mondo:0100150');
    expect(box).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText(/Incomplete IDs are not saved/)).toBeNull();
  });

  it('changes only the inheritance, and saves no condition when everything is empty again', async () => {
    const { user, latest } = open({ ...GENE_ONLY, condition: MYOPATHY });
    await user.click(byId('btn-inh-autosomal_dominant'));
    expect(latest().condition).toEqual({ ...MYOPATHY, inheritance: 'autosomal_dominant' });
    await user.click(byId('btn-inh-unknown'));
    await user.clear(screen.getByLabelText(/^condition name$/i));
    expect(latest().condition).toBeNull();
  });
});

describe('editing the gene', () => {
  it('says beside the gene that a new gene reopened the question', async () => {
    const { user, latest } = open(DECIDED);
    await user.type(screen.getByLabelText(/^gene symbol$/i), 'x');
    expect(latest()).toMatchObject({ gene: 'RYR1X', gene_decision: 'not_decided' });
    expect(screen.getByText(/reset to Not decided because the gene changed/)).toHaveAttribute('data-area', 'gene');
  });

  it('takes a suggested gene, keeps the condition and names the source', async () => {
    const { user, latest } = open({ ...DECIDED, gene: 'MYH7' });
    await user.click(byId('btn-use-gene-suggestion-0'));
    expect(latest()).toMatchObject({ gene: 'RYR1', gene_decision: 'not_decided', condition: MYOPATHY });
    expect(screen.getByText(/^Gene set to RYR1 from /)).toHaveAttribute('data-area', 'gene');
    expect(document.getElementById('btn-use-gene-suggestion-0')).toBeNull();
  });
});

describe('taking a value from a source', () => {
  it('fills the inheritance a panel lists and keeps the name and the MONDO id', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer('PanelApp', [panelItem('Malignant hyperthermia', 'autosomal_dominant')])));
    await performLookup('panelapp-uk', 'RYR1');
    const { user, latest } = open({ ...GENE_ONLY, condition: MYOPATHY });
    await user.click(byId('btn-gene-src-curations'));
    expect(screen.getByText('Mode of inheritance:')).toBeInTheDocument();
    await user.click(byId('btn-inh-source-choice-0'));
    expect(latest().condition).toEqual({ ...MYOPATHY, inheritance: 'autosomal_dominant' });
    expect(screen.getByText(/^Inheritance set from .*\(condition name and MONDO preserved\)/)).toHaveAttribute('data-area', 'evidence');
  });

  it('fills the inheritance also from the panel itself', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer('PanelApp', [panelItem('Malignant hyperthermia', 'autosomal_dominant')])));
    await performLookup('panelapp-uk', 'RYR1');
    const { user, latest } = open({ ...GENE_ONLY, condition: MYOPATHY });
    await user.click(byId('btn-gene-src-panelapp-uk'));
    await user.click(byId('btn-lookup-action-panelapp-uk-0'));
    expect(latest().condition).toEqual({ ...MYOPATHY, inheritance: 'autosomal_dominant' });
  });

  it('keeps the inheritance of the case when the curation does not list one', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer('ClinGen', [clingenItem('King-Denborough syndrome', 'MONDO:0007778', 'unknown')])));
    await performLookup('clingen', 'RYR1');
    const { user, latest } = open({ ...GENE_ONLY, condition: { ...MYOPATHY, inheritance: 'autosomal_recessive' } });
    await user.click(screen.getByRole('button', { name: 'Use condition' }));
    expect(latest().condition).toEqual({ name: 'King-Denborough syndrome', mondo: 'MONDO:0007778', inheritance: 'autosomal_recessive' });
  });

  it('fills the condition also from the source itself', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer('ClinGen', [clingenItem('King-Denborough syndrome', 'MONDO:0007778', 'autosomal_dominant')])));
    await performLookup('clingen', 'RYR1');
    const { user, latest } = open(GENE_ONLY);
    await user.click(byId('btn-gene-src-clingen'));
    await user.click(byId('btn-lookup-action-clingen-0'));
    expect(latest()).toMatchObject({
      condition: { name: 'King-Denborough syndrome', mondo: 'MONDO:0007778', inheritance: 'autosomal_dominant' },
      gene_decision: 'not_decided',
    });
  });

  it('does not remember a gene whose answer arrives after another tab was opened', async () => {
    window.localStorage.setItem(RECENT_OPT_IN_KEY, 'true');
    let arrive!: (value: unknown) => void;
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise((resolve) => { arrive = resolve; })));
    const { user } = open(GENE_ONLY);
    await user.click(byId('btn-lookup-clingen'));
    await user.click(byId('btn-gene-src-g2p'));
    arrive(answer('ClinGen', [clingenItem('RYR1-related myopathy', 'MONDO:0100150', 'autosomal_recessive')]));
    // Long enough for the answer to be read, if the page still listened to it.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(window.localStorage.getItem(RECENT_DATA_KEY)).toBeNull();
  });
});

describe('recent conditions', () => {
  it('can be used when they were stored without a MONDO id', async () => {
    window.localStorage.setItem(RECENT_OPT_IN_KEY, 'true');
    const conditions = [{ name: 'Central core disease', mondo: null, inheritance: 'unknown', updatedOn: '2026-12-20' }];
    window.localStorage.setItem(RECENT_DATA_KEY, JSON.stringify({ variants: [], genes: [], conditions }));
    const { user, latest } = open({ ...GENE_ONLY, condition: MYOPATHY });
    await user.click(byId('btn-gene-src-curations'));
    await user.click(screen.getByRole('button', { name: 'Use condition' }));
    expect(latest().condition).toEqual({ name: 'Central core disease', inheritance: 'unknown' });
    expect(screen.getByLabelText(/mondo condition identifier/i)).toHaveValue('');
  });

  it('are offered with their date while the curator keeps them switched on', async () => {
    window.localStorage.setItem(RECENT_OPT_IN_KEY, 'true');
    const conditions = [{ ...MYOPATHY, inheritance: 'autosomal_dominant', updatedOn: '2026-12-20' }];
    window.localStorage.setItem(RECENT_DATA_KEY, JSON.stringify({ variants: [], genes: ['MYH7'], conditions }));
    const { user, latest } = open(GENE_ONLY);
    expect(screen.getByRole('button', { name: /Use gene MYH7/ })).toBeInTheDocument();

    await user.click(byId('btn-gene-src-curations'));
    await user.click(screen.getByRole('button', { name: 'Use condition' }));
    expect(latest().condition).toEqual({ ...MYOPATHY, inheritance: 'autosomal_dominant' });
    expect(screen.getByText(/^Condition set to RYR1-related myopathy from Recent inputs \(2026-12-20\)\./)).toBeInTheDocument();

    await user.click(screen.getByLabelText(/save recent inputs/i));
    expect(screen.queryByRole('button', { name: /Use gene MYH7/ })).toBeNull();
    expect(screen.getByText('No curations looked up for this gene yet')).toBeInTheDocument();
  });
});
