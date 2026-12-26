import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLookupCache } from '../../lib/api';
import { BRCA1_VCV17677_SUBMISSIONS } from '../../test-fixtures/clinvarBrca1';
import type { CaseFile } from '../../lib/types';
import { LabReportsSection } from './LabReportsSection';

function makeCase(overrides: Partial<CaseFile> = {}): CaseFile {
  return {
    format: 2,
    app_version: '1.0.0',
    saved_on: '2026-12-21',
    rule_set: { id: 'acmg-amp-points', version: '0.19.0-draft' },
    variant: 'NM_007294.4(BRCA1):c.5266dup',
    gene: 'BRCA1',
    gene_decision: 'established',
    today: [],
    records: [],
    identity: {
      allele_id: 'CA00017677',
      grch38: 'NC_000017.11:g.43057063dup',
      grch37: null,
      mane_select: 'NM_007294.4:c.5266dup',
      coding: [],
      protein: 'NP_009225.1:p.Gln1756fs',
      gene: 'BRCA1',
      clinvar_variation: 17677,
      dbsnp: null,
      checked_with: 'ClinGen Allele Registry',
      checked_on: '2026-12-21',
    },
    condition: {
      name: 'Hereditary breast ovarian cancer syndrome',
      mondo: 'MONDO:0011450',
      inheritance: 'autosomal_dominant',
    },
    ...overrides,
  };
}

function Harness({ initial }: { initial: CaseFile }) {
  const [caseFile, setCaseFile] = useState(initial);
  const [kept, setKept] = useState('');
  return (
    <div>
      <button id="test-undo" type="button" onClick={() => setCaseFile(initial)}>Undo</button>
      <div data-testid="kept">{kept}</div>
      <div data-testid="today-count">{caseFile.today.length}</div>
      <div data-testid="obs-count">{caseFile.review?.observations?.length ?? 0}</div>
      <LabReportsSection
        caseFile={caseFile}
        onChange={setCaseFile}
        onKeepLookup={() => setKept('Kept observation')}
      />
    </div>
  );
}

describe('LabReportsSection structured ClinVar workflow', () => {
  beforeEach(() => {
    clearLookupCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('displays structured ClinVar submissions, filters, expands provenance, imports selected without counting codes, and handles duplicates', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          source: 'ClinVar',
          fetched_on: '2026-12-21',
          data: BRCA1_VCV17677_SUBMISSIONS.map((submission) => ({
            title: `${submission.submitter} (${submission.accession})`,
            detail: `${submission.classification} · ${submission.review_status}`,
            submission,
          })),
        }),
      }),
    );

    render(<Harness initial={makeCase()} />);

    await user.click(document.getElementById('btn-lookup-clinvar')!);

    // The labs' classes carry the rule status once, in the section header, not on each row.
    expect(await screen.findByText('SCV000271320')).toBeInTheDocument();
    expect(screen.getByText('Classes as the labs reported them. ClassiVAR does not score them.')).toBeInTheDocument();
    expect(screen.getAllByText('UNVERIFIED rules v0.19.0-draft')).toHaveLength(1);
    for (const sub of BRCA1_VCV17677_SUBMISSIONS) {
      expect(screen.getByText(sub.accession).closest('.clinvar-row')).not.toHaveTextContent('UNVERIFIED');
    }
    expect(screen.getByText('SCV007449512')).toBeInTheDocument();
    expect(screen.getByText('SCV000086949')).toBeInTheDocument();
    expect(screen.getAllByText(/Unclassified/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Date unknown/i).length).toBeGreaterThanOrEqual(1);

    // Different MONDO ID (MONDO:0015356 vs MONDO:0011450) is visibly marked excluded from comparison.
    expect(
      screen.getByText(/Different condition · excluded from comparison/i),
    ).toBeInTheDocument();

    // Expand LMM submission to verify narrative, stated criteria text, PubMed links, and ClinVar link.
    await user.click(document.getElementById('btn-expand-scv-SCV000271320')!);
    expect(screen.getByText('PS4, PVS1')).toBeInTheDocument();
    expect(screen.getByText(/Ashkenazi Jewish population/i)).toBeInTheDocument();
    const pmidLink = screen.getByRole('link', { name: /PMID 22185575/i });
    expect(pmidLink).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/22185575/');
    const clinvarLink = screen.getByRole('link', { name: /View on ClinVar/i });
    expect(clinvarLink).toHaveAttribute(
      'href',
      'https://www.ncbi.nlm.nih.gov/clinvar/variation/17677/',
    );

    // Filter to LMM and select it for explicit import.
    await user.type(screen.getByLabelText(/Filter ClinVar submissions/i), 'Mass General');
    expect(screen.queryByText('SCV007449512')).not.toBeInTheDocument();

    const checkbox = screen.getByLabelText(/Select .*SCV000271320.* for import/i);
    await user.click(checkbox);
    await user.click(document.getElementById('btn-import-clinvar-selected')!);

    // Imported into caseFile.records with provenance, zero counted criteria in today.
    await waitFor(() => {
      expect(screen.getByText(/Imported 1 record/i)).toHaveAttribute('role', 'status');
    });
    expect(screen.getByTestId('today-count')).toHaveTextContent('0');
    expect(screen.getByRole('heading', { name: /Lab reports \(1\)/i })).toBeInTheDocument();

    // Duplicate protection: SCV000271320 checkbox is now disabled / marked already imported.
    expect(screen.getByLabelText(/Select .*SCV000271320.* for import/i)).toBeDisabled();
    expect(screen.getAllByText(/^Already imported$/i).length).toBeGreaterThanOrEqual(2);

    // A note on the lab's reasoning is kept as an observation and counts nothing.
    expect(screen.getByRole('button', { name: /Add a note on the lab's reasoning/ })).toBeInTheDocument();
    await user.click(document.getElementById('btn-reconstruct-record-0')!);
    await user.type(
      screen.getByLabelText(/What the lab argued/i),
      'Lab narrative describes founder cases and LOF frameshift.',
    );
    await user.click(screen.getByLabelText(/This is my own note/i));
    await user.click(document.getElementById('btn-save-reconstruction-0')!);

    expect(screen.getByTestId('obs-count')).toHaveTextContent('1');
    expect(screen.getByTestId('today-count')).toHaveTextContent('0');
  });

  it('flags changed variant ClinVar ID mismatch explicitly without wiping existing records', async () => {
    const user = userEvent.setup();
    const initial = makeCase({
      records: [
        {
          label: 'Previous Lab',
          year: '2022-11-23',
          class: 'pathogenic',
          criteria: [],
          source: {
            accession: 'SCV000271320',
            review_status: 'criteria provided, single submitter',
            last_evaluated: '2022-11-23',
            stated_criteria: 'PS4, PVS1',
            narrative: '',
            pubmed_ids: [],
            imported_on: '2026-12-20',
          },
        },
      ],
    });

    render(<Harness initial={initial} />);
    const input = document.getElementById('clinvar-id-input') as HTMLInputElement;
    await user.clear(input);
    await user.type(input, '65979');

    expect(
      screen.getByText(/differs from the checked variant's ClinVar ID \(17677\)/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Lab reports \(1\)/i })).toBeInTheDocument();
  });

  it('bounds manual lab condition, disables add at record cap, and keeps inputs when onChange rejects', async () => {
    const user = userEvent.setup();
    render(
      <LabReportsSection
        caseFile={makeCase()}
        onChange={() => 'Rejected by engine'}
        onKeepLookup={vi.fn()}
      />,
    );
    await user.click(document.getElementById('btn-toggle-manual-lab')!);
    await user.type(document.getElementById('lab-name-input')!, 'Lab X');
    await user.type(document.getElementById('lab-condition-input')!, 'C'.repeat(210));
    await user.click(document.getElementById('btn-add-record')!);
    expect(document.getElementById('lab-name-input')).toHaveValue('Lab X');
    expect(screen.getByRole('alert')).toHaveTextContent('Rejected by engine');

    const fullRecords = Array.from({ length: 30 }, (_, i) => ({
      label: `Lab ${i}`,
      year: 2024,
      class: 'vus' as const,
      criteria: [],
    }));
    render(
      <LabReportsSection
        caseFile={makeCase({ records: fullRecords })}
        onChange={vi.fn()}
        onKeepLookup={vi.fn()}
      />,
    );
    const toggles = document.querySelectorAll('#btn-toggle-manual-lab');
    await user.click(toggles[toggles.length - 1]!);
    expect(document.querySelectorAll('#btn-add-record')[1]).toBeDisabled();
  });

  it.each(['btn-remove-record-0', 'test-undo'])('drops the "saved" note when the lab report goes away: %s', async (button) => {
    const user = userEvent.setup();
    render(<Harness initial={makeCase()} />);
    await user.click(document.getElementById('btn-toggle-manual-lab')!);
    await user.type(document.getElementById('lab-name-input')!, 'Lab X');
    await user.click(document.getElementById('btn-add-record')!);
    expect(screen.getByText(/Lab report saved/)).toBeInTheDocument();
    await user.click(document.getElementById(button)!);
    expect(screen.queryByText(/Lab report saved/)).not.toBeInTheDocument();
  });

  it('keeps the year of a report from before 2000 and refuses an impossible year', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(next: CaseFile) => string | null>(() => null);
    render(
      <LabReportsSection caseFile={makeCase()} onChange={onChange} onKeepLookup={vi.fn()} />,
    );
    await user.click(document.getElementById('btn-toggle-manual-lab')!);
    await user.type(document.getElementById('lab-name-input')!, 'Lab X');
    const year = document.getElementById('lab-year-input')!;
    await user.clear(year);
    await user.type(year, '195');
    fireEvent.submit(year.closest('form')!);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a report year between');

    await user.clear(year);
    await user.type(year, '1995.7');
    fireEvent.submit(year.closest('form')!);
    expect(onChange).not.toHaveBeenCalled();

    await user.clear(year);
    await user.type(year, '1995');
    fireEvent.submit(year.closest('form')!);
    expect(onChange.mock.calls[0]?.[0].records[0]?.year).toBe(1995);
  });
});
