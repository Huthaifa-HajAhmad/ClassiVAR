import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLookupCache } from '../../lib/api';
import { describeVariantEvidence, summarizeVariantEvidence } from '../../lib/caseHelpers';
import { RECENT_DATA_KEY, RECENT_OPT_IN_KEY } from '../../lib/recentInputs';
import type { CaseFile } from '../../lib/types';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { ALT_RYR1_IDENTITY, EMPTY_ASSESSMENT, EMPTY_CASE } from '../../test-fixtures/variantIntake';
import { IdentityDetailsGrid } from './IdentityDetailsGrid';
import { VariantStep } from './VariantStep';

const CHECKED_ONLY: CaseFile = { ...REAL_RYR1_CASE, today: [], records: [], review: undefined };
const WITH_BA1: CaseFile = { ...REAL_RYR1_CASE, today: [{ code: 'BA1', strength: 'stand_alone' }] };
const BRCA1 = 'NM_007294.4:c.5266dup';
const REFUSED = 'The engine refused this case.';

const byId = (id: string) => document.getElementById(id)!;

/** Shows the page with a case that it can change. `refuse` makes every change fail, as the engine can. */
function open(initial: CaseFile, { refuse = false } = {}) {
  const onChange = vi.fn<(next: CaseFile) => string | null>(() => (refuse ? REFUSED : null));
  function Page() {
    const [caseFile, setCaseFile] = useState(initial);
    return (
      <VariantStep
        caseFile={caseFile}
        assessment={EMPTY_ASSESSMENT}
        onChange={(next) => {
          const error = onChange(next);
          if (!error) setCaseFile(next);
          return error;
        }}
        onGoTo={vi.fn()}
      />
    );
  }
  render(<Page />);
  return { user: userEvent.setup(), onChange, box: screen.getByLabelText(/variant coordinate/i) };
}

function saveRecent(...variants: { value: string; build?: string }[]) {
  window.localStorage.setItem(RECENT_OPT_IN_KEY, 'true');
  const dated = variants.map((v) => ({ ...v, updatedOn: '2026-12-21' }));
  window.localStorage.setItem(RECENT_DATA_KEY, JSON.stringify({ variants: dated, genes: [], conditions: [] }));
}

function registryReturns(identity: CaseFile['identity']) {
  const answer = {
    ok: true,
    source: 'ClinGen Allele Registry',
    fetched_on: '2026-12-21',
    data: [{ title: identity!.allele_id, detail: 'one allele', identity }],
  };
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => answer }));
}

afterEach(() => vi.unstubAllGlobals());
beforeEach(() => {
  window.localStorage.clear();
  clearLookupCache();
  vi.restoreAllMocks();
});

describe('choosing a recent variant', () => {
  it('fills the text and the build when the case holds no evidence', async () => {
    saveRecent({ value: 'chr19:38500636:C:T', build: 'GRCh38' });
    const { user, onChange, box } = open(CHECKED_ONLY);
    await user.click(byId('btn-recent-variant-0'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...CHECKED_ONLY, variant: 'chr19:38500636:C:T', identity: null });
    expect(box).toHaveValue('chr19:38500636:C:T');
    expect(byId('btn-build-GRCh38')).toHaveAttribute('aria-pressed', 'true');
  });

  it('asks first when evidence would be lost, then clears it', async () => {
    saveRecent({ value: 'chr17:43057065:G:GG', build: 'GRCh38' });
    const { user, onChange, box } = open(REAL_RYR1_CASE);
    await user.click(byId('btn-recent-variant-0'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Switching to chr17:43057065:G:GG will clear');

    await user.click(byId('btn-confirm-proceed'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ variant: 'chr17:43057065:G:GG', identity: null, today: [], records: [] }),
    );
    expect(box).toHaveValue('chr17:43057065:G:GG');
    expect(byId('btn-build-GRCh38')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Switched variant to chr17:43057065:G:GG and cleared prior variant evidence.')).toBeInTheDocument();
  });

  it('puts a confirmed switch first in the list of recent variants', async () => {
    saveRecent({ value: 'rs118192124' });
    const { user, box } = open(REAL_RYR1_CASE);
    await user.clear(box);
    await user.type(box, BRCA1);
    await user.click(byId('btn-switch-variant-clear'));
    await user.click(byId('btn-confirm-proceed'));
    expect(byId('btn-recent-variant-0')).toHaveTextContent(BRCA1);
    expect(byId('btn-recent-variant-1')).toHaveTextContent('rs118192124');
  });

  it('changes nothing on the page when the case refuses the variant', async () => {
    saveRecent({ value: 'chr19:38500636:C:T', build: 'GRCh38' });
    const { user, box } = open(CHECKED_ONLY, { refuse: true });
    await user.click(byId('btn-recent-variant-0'));
    expect(box).toHaveValue(CHECKED_ONLY.variant);
    expect(byId('btn-build-GRCh38')).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('choosing the genome build', () => {
  it('removes a checked identity that no evidence depends on, and a second click takes the choice back', async () => {
    const { user, onChange } = open(CHECKED_ONLY);
    await user.click(byId('btn-build-GRCh37'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...CHECKED_ONLY, identity: null });
    expect(byId('btn-build-GRCh37')).toHaveAttribute('aria-pressed', 'true');
    await user.click(byId('btn-build-GRCh37'));
    expect(byId('btn-build-GRCh37')).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps the identity while evidence depends on it', async () => {
    const { user, onChange } = open(REAL_RYR1_CASE);
    await user.click(byId('btn-build-GRCh37'));
    expect(byId('btn-build-GRCh37')).toHaveAttribute('aria-pressed', 'true');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('asks before BA1 loses the identity it was checked against', async () => {
    const { user, onChange } = open(WITH_BA1);
    await user.click(byId('btn-build-GRCh37'));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Clear checked identity and remove BA1?');
    expect(byId('btn-build-GRCh37')).toHaveAttribute('aria-pressed', 'false');
    expect(onChange).not.toHaveBeenCalled();

    await user.click(byId('btn-confirm-proceed'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ identity: null, today: [] }));
    expect(screen.getByText(/^Cleared checked identity and removed BA1/)).toBeInTheDocument();
  });
});

describe('the checked identity', () => {
  it('is removed at once when BA1 does not depend on it', async () => {
    const { user, onChange } = open(REAL_RYR1_CASE);
    await user.click(byId('btn-clear-identity'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...REAL_RYR1_CASE, identity: null });
  });

  it('offers its gene when the case names another one, and reopens the gene question', async () => {
    const { user, onChange } = open({ ...REAL_RYR1_CASE, gene: 'MYH7' });
    expect(screen.getByText(/Suggested gene from checked identity/)).toHaveTextContent('current case gene is MYH7;');
    await user.click(byId('btn-use-identity-gene'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ ...REAL_RYR1_CASE, gene: 'RYR1', gene_decision: 'not_decided' });
    expect(screen.getByText('Gene symbol set to RYR1.')).toBeInTheDocument();
    expect(document.getElementById('btn-use-identity-gene')).toBeNull();
  });

  it('says that a case without a gene is blank', () => {
    open({ ...REAL_RYR1_CASE, gene: '' });
    expect(screen.getByText(/Suggested gene from checked identity/)).toHaveTextContent('current case gene is blank;');
  });

  it('is not reported as confirmed when the case refuses it', async () => {
    registryReturns(REAL_RYR1_CASE.identity);
    const { user, onChange } = open({ ...EMPTY_CASE, variant: 'CA024770' }, { refuse: true });
    await user.click(byId('btn-lookup-registry'));
    await vi.waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(screen.queryByText(/Variant identity confirmed/)).toBeNull();
    expect(screen.queryByText('Checked variant identity')).toBeNull();
  });

  it('says which evidence a confirmed switch to another allele cleared', async () => {
    registryReturns(ALT_RYR1_IDENTITY);
    const { user, box } = open(REAL_RYR1_CASE);
    await user.clear(box);
    await user.type(box, 'CA2335053349');
    await user.click(byId('btn-lookup-registry'));
    await user.click(await screen.findByRole('button', { name: /use this identity/i }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      `will clear ${describeVariantEvidence(summarizeVariantEvidence(REAL_RYR1_CASE))} so evidence`,
    );
    await user.click(byId('btn-confirm-proceed'));
    expect(screen.getByText('Switched to NM_000540.3:c.7354C= and cleared prior variant evidence.')).toBeInTheDocument();
    expect(box).toHaveValue('NM_000540.3:c.7354C=');
  });
});

describe('a change that the case refuses', () => {
  it('keeps the gene and says nothing about a new one', async () => {
    const { user, onChange } = open({ ...REAL_RYR1_CASE, gene: 'MYH7' }, { refuse: true });
    await user.click(byId('btn-use-identity-gene'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Gene symbol set to/)).toBeNull();
  });

  it('keeps the identity after a confirmed clear', async () => {
    const { user, onChange } = open(WITH_BA1, { refuse: true });
    await user.click(byId('btn-clear-identity'));
    await user.click(byId('btn-confirm-proceed'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/^Cleared checked identity/)).toBeNull();
    expect(screen.getByText('Checked variant identity')).toBeInTheDocument();
  });

  it('keeps the typed text after a confirmed switch, so the curator can go back', async () => {
    const { user, box } = open(REAL_RYR1_CASE, { refuse: true });
    await user.clear(box);
    await user.type(box, BRCA1);
    await user.click(byId('btn-switch-variant-clear'));
    await user.click(byId('btn-confirm-proceed'));
    expect(screen.queryByText(/^Switched variant to/)).toBeNull();
    expect(box).toHaveValue(BRCA1);
    expect(byId('btn-keep-current-variant')).toBeInTheDocument();
  });
});

describe('IdentityDetailsGrid', () => {
  it('links to the record of the variant in each database', () => {
    render(<IdentityDetailsGrid identity={REAL_RYR1_CASE.identity!} />);
    const hrefOf = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(hrefOf('CA024770')).toMatch(/by_caid\?caid=CA024770$/);
    expect(hrefOf('VCV000065979')).toBe('https://www.ncbi.nlm.nih.gov/clinvar/variation/65979/');
    expect(hrefOf('rs118192124')).toBe('https://www.ncbi.nlm.nih.gov/snp/rs118192124');
    expect(screen.getByText('Gene: RYR1')).toBeInTheDocument();
    expect(screen.queryByText('Other coding transcripts')).toBeNull();
    expect(screen.queryByText(/sources ready/)).toBeNull();
  });

  it('says what the registry did not return instead of leaving it out', () => {
    const coding = ['NM_1.1:c.1A>G', 'NM_2.1:c.1A>G', 'NM_3.1:c.1A>G', 'NM_4.1:c.1A>G', 'NM_5.1:c.1A>G', 'NM_6.1:c.1A>G'];
    render(
      <IdentityDetailsGrid
        identity={{
          ...REAL_RYR1_CASE.identity!,
          allele_id: null, grch37: null, grch38: null, protein: null, mane_select: null, gene: null,
          clinvar_variation: null, dbsnp: null, coding,
        }}
      />,
    );
    expect(screen.getAllByText('Not returned')).toHaveLength(3);
    expect(screen.getByText('Transcript').nextSibling).toHaveTextContent('NM_1.1:c.1A>G');
    expect(screen.getByText('Other coding transcripts').nextSibling).toHaveTextContent(coding.slice(1, 5).join(', '));
    expect(screen.queryByText(/NM_6\.1/)).toBeNull();
    expect(screen.getByText('No ClinVar VCV linked')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(/^Gene:/)).toBeNull();
  });
});
