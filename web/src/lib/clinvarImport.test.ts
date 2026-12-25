import { describe, expect, it } from 'vitest';
import {
  assess_case_json,
  load_case_json,
  new_case_json,
  save_case_json,
} from '../pkg/classivar_wasm.js';
import { normalizeCaseForSave } from './caseHelpers';
import {
  clinvarSubmissionUrl,
  filterClinVarSubmissions,
  planClinVarImport,
  pubmedUrl,
} from './clinvarImport';
import { SOURCE_COVERAGE } from './sourceCoverage';
import type { Submission, Condition, SavedRecord } from './types';
import { BRCA1_VCV17677_SUBMISSIONS } from '../test-fixtures/clinvarBrca1';

describe('planClinVarImport', () => {
  it('converts classified submissions oldest-first, skips unclassified, and never counts criteria', () => {
    const plan = planClinVarImport(BRCA1_VCV17677_SUBMISSIONS, {
      existingRecords: [],
      today: '2026-12-21',
    });

    expect(plan.records).toHaveLength(3);
    expect(plan.unclassified).toBe(1);
    expect(plan.alreadyThere).toBe(0);
    expect(plan.noRoom).toBe(0);
    expect(plan.records.map((r) => r.year)).toEqual(['2015-02-11', '2022-11-23', '2024-04-25']);

    for (const rec of plan.records) {
      expect(rec.criteria).toEqual([]);
      expect(rec.source?.imported_on).toBe('2026-12-21');
    }

    const lmm = plan.records.find((r) => r.source?.accession === 'SCV000271320')!;
    expect(lmm.label.length).toBeLessThanOrEqual(60);
    expect(lmm.label.endsWith('…')).toBe(true);
    expect(lmm.source?.stated_criteria).toBe('PS4, PVS1');
    expect(lmm.source?.pubmed_ids).toEqual(['22185575', '9042909']);
    expect(plan.summary).toMatch(/Imported 3 records/);
    expect(plan.summary).toMatch(/1 had no class/);
  });

  it('respects explicit selection, skips duplicates, and keeps newest when at record limit', () => {
    const existing: SavedRecord[] = [
      {
        label: 'Existing IGM',
        year: '2024-04-25',
        class: 'pathogenic',
        criteria: [],
        source: {
          accession: 'SCV007449512',
          review_status: 'criteria provided, single submitter',
          last_evaluated: '2024-04-25',
          stated_criteria: 'PVS1_Strong, PS3, PS4',
          narrative: '',
          pubmed_ids: [],
          imported_on: '2026-12-20',
        },
      },
    ];

    const plan = planClinVarImport(BRCA1_VCV17677_SUBMISSIONS, {
      existingRecords: existing,
      selectedAccessions: new Set(['SCV000212010', 'SCV000271320', 'SCV007449512']),
      maxRecords: 2,
      today: '2026-12-21',
    });

    expect(plan.alreadyThere).toBe(1);
    expect(plan.noRoom).toBe(1);
    expect(plan.records).toHaveLength(1);
    expect(plan.records[0]!.source?.accession).toBe('SCV000271320');
    expect(plan.summary).toMatch(/already in the case/);
    expect(plan.summary).toMatch(/did not fit/);
  });

  it('bounds long text, drops malformed dates/MONDO/PMIDs, and cuts stated_criteria at whole codes', () => {
    const dirty: Submission[] = [
      {
        variation_accession: 'VCV000017677',
        variation_name: 'NM_007294.4(BRCA1):c.5266dup (p.Gln1756fs)',
        source_url: 'https://www.ncbi.nlm.nih.gov/clinvar/variation/17677/',
        accession: 'SCV999999',
        submitter: 'L'.repeat(120),
        last_evaluated: '2023-02-29',
        classification: 'Pathogenic',
        class: 'pathogenic',
        review_status: 'criteria provided',
        condition: {
          name: 'C'.repeat(250),
          mondo: 'NOT-A-MONDO',
          inheritance: 'unknown',
        },
        stated_criteria: Array.from({ length: 40 }, () => 'PS4_moderate').join(', '),
        narrative: 'word '.repeat(600),
        pubmed_ids: [
          '00123',
          'bad',
          ...Array.from({ length: 25 }, (_, i) => String(10_000_000 + i)),
          '10000000',
        ],
      },
    ];

    const plan = planClinVarImport([...dirty, ...dirty], { existingRecords: [], today: '2026-12-21' });
    expect(plan.records).toHaveLength(1);
    expect(plan.summary).toMatch(/shortened|omitted/i);
    const rec = plan.records[0]!;
    expect(rec.year).toBeNull();
    expect(rec.source?.last_evaluated).toBeNull();
    expect(rec.label).toHaveLength(60);
    expect(rec.label.endsWith('…')).toBe(true);
    expect(rec.condition?.name).toHaveLength(200);
    expect(rec.condition?.mondo).toBeUndefined();
    expect(rec.source?.stated_criteria?.length).toBeLessThanOrEqual(300);
    expect(rec.source?.stated_criteria?.endsWith('PS4_moderate, …')).toBe(true);
    expect(rec.source?.narrative.length).toBeLessThanOrEqual(2000);
    expect(rec.source?.narrative.endsWith('…')).toBe(true);
    expect(rec.source?.pubmed_ids).toHaveLength(20);
    expect(rec.source?.pubmed_ids[0]).toBe('10000000');
  });

  it('warns when accession, review status, evaluation date, or invalid MONDO is shortened or omitted', () => {
    const base: Submission = {
      variation_accession: 'VCV000017677',
      variation_name: 'NM_007294.4(BRCA1):c.5266dup (p.Gln1756fs)',
      source_url: 'https://www.ncbi.nlm.nih.gov/clinvar/variation/17677/',
      accession: 'SCV000123456',
      submitter: 'Lab A',
      last_evaluated: '2024-01-01',
      classification: 'Pathogenic',
      class: 'pathogenic',
      review_status: 'criteria provided',
      condition: { name: 'Condition A', inheritance: 'unknown' },
      stated_criteria: null,
      narrative: '',
      pubmed_ids: [],
    };
    const longAcc = planClinVarImport([{ ...base, accession: 'S'.repeat(320) }], { existingRecords: [] });
    expect(longAcc.summary).toMatch(/shortened|omitted/i);

    const longStatus = planClinVarImport([{ ...base, review_status: 'r'.repeat(320) }], { existingRecords: [] });
    expect(longStatus.summary).toMatch(/shortened|omitted/i);

    const badDate = planClinVarImport([{ ...base, last_evaluated: '2023-02-29' }], { existingRecords: [] });
    expect(badDate.summary).toMatch(/shortened|omitted/i);

    const badMondo = planClinVarImport(
      [{ ...base, condition: { name: 'Condition A', mondo: 'INVALID', inheritance: 'unknown' } }],
      { existingRecords: [] },
    );
    expect(badMondo.summary).toMatch(/shortened|omitted/i);
  });

  it('survives real WASM saveCase and loadCase round-trip without counting lab codes', async () => {
    const fresh = JSON.parse(new_case_json('2026-12-21'));
    const plan = planClinVarImport(BRCA1_VCV17677_SUBMISSIONS, {
      existingRecords: fresh.records,
      today: '2026-12-21',
    });

    const withRecords = normalizeCaseForSave({
      ...fresh,
      variant: 'NM_007294.4:c.5266dup',
      gene: 'BRCA1',
      gene_decision: 'established',
      records: [...fresh.records, ...plan.records],
    });

    const json = save_case_json(JSON.stringify(withRecords));
    const reopened = JSON.parse(load_case_json(json));
    const scored = JSON.parse(assess_case_json(JSON.stringify(reopened)));

    expect(reopened.records).toHaveLength(3);
    expect(reopened.today).toEqual([]);
    expect(scored.classification).toBeNull();

    const lmm = reopened.records.find(
      (r: SavedRecord) => r.source?.accession === 'SCV000271320',
    )!;
    expect(lmm.criteria).toEqual([]);
    expect(lmm.source?.stated_criteria).toBe('PS4, PVS1');
    expect(lmm.source?.pubmed_ids).toEqual(['22185575', '9042909']);
    expect(lmm.source?.narrative).toContain('Ashkenazi Jewish');

    const igm = reopened.records.find(
      (r: SavedRecord) => r.source?.accession === 'SCV007449512',
    )!;
    expect(igm.condition?.mondo).toBe('MONDO:0015356');
    expect(igm.source?.pubmed_ids).toHaveLength(7);
  });
});

describe('filterClinVarSubmissions and URL helpers', () => {
  it('filters by query, class group, condition match, and import status', () => {
    const caseCondition: Condition = {
      name: 'Hereditary breast ovarian cancer syndrome',
      mondo: 'MONDO:0011450',
      inheritance: 'autosomal_dominant',
    };
    const existing = new Set(['SCV000212010']);

    expect(
      filterClinVarSubmissions(BRCA1_VCV17677_SUBMISSIONS, {
        search: 'Nationwide',
        classFilter: 'all',
        conditionFilter: 'all',
        statusFilter: 'all',
        caseCondition,
        existingAccessions: existing,
      }).map((s) => s.accession),
    ).toEqual(['SCV007449512']);

    expect(
      filterClinVarSubmissions(BRCA1_VCV17677_SUBMISSIONS, {
        search: '',
        classFilter: 'unclassified',
        conditionFilter: 'all',
        statusFilter: 'all',
        caseCondition,
        existingAccessions: existing,
      }).map((s) => s.accession),
    ).toEqual(['SCV000086949']);

    // SCV007449512 has MONDO:0015356 which differs from MONDO:0011450.
    expect(
      filterClinVarSubmissions(BRCA1_VCV17677_SUBMISSIONS, {
        search: '',
        classFilter: 'all',
        conditionFilter: 'different',
        statusFilter: 'all',
        caseCondition,
        existingAccessions: existing,
      }).map((s) => s.accession),
    ).toEqual(['SCV007449512']);

    expect(
      filterClinVarSubmissions(BRCA1_VCV17677_SUBMISSIONS, {
        search: '',
        classFilter: 'all',
        conditionFilter: 'all',
        statusFilter: 'already_imported',
        caseCondition,
        existingAccessions: existing,
      }).map((s) => s.accession),
    ).toEqual(['SCV000212010']);
  });

  it('builds safe PubMed and ClinVar source links only for valid IDs', () => {
    expect(pubmedUrl('22185575')).toBe('https://pubmed.ncbi.nlm.nih.gov/22185575/');
    expect(pubmedUrl('javascript:alert(1)')).toBeNull();
    expect(clinvarSubmissionUrl(BRCA1_VCV17677_SUBMISSIONS[1]!)).toBe(
      'https://www.ncbi.nlm.nih.gov/clinvar/variation/17677/',
    );
    expect(
      clinvarSubmissionUrl({
        ...BRCA1_VCV17677_SUBMISSIONS[1]!,
        source_url: 'javascript:bad',
      }),
    ).toBe('https://www.ncbi.nlm.nih.gov/clinvar/?term=SCV000271320');
  });
});

describe('SOURCE_COVERAGE', () => {
  it('inventories all six evidence categories and key sources honestly', () => {
    const categories = new Set(SOURCE_COVERAGE.map((entry) => entry.category));
    expect(categories).toEqual(
      new Set([
        'population',
        'consequence',
        'prediction',
        'gene_validity',
        'specifications',
        'publications',
      ]),
    );
    const names = SOURCE_COVERAGE.map((e) => e.name).join(' ');
    for (const required of ['gnomAD', 'REVEL', 'SpliceAI', 'CADD', 'MANE', 'PubMed']) {
      expect(names).toContain(required);
    }
    const gnomad = SOURCE_COVERAGE.find((e) => e.id === 'gnomad-v4')!;
    expect(gnomad.status).toBe('available');
    const aou = SOURCE_COVERAGE.find((e) => e.id === 'all-of-us')!;
    expect(aou.status).toBe('not_integrated');
    const dbnsfp = SOURCE_COVERAGE.find((e) => e.id === 'dbnsfp')!;
    expect(dbnsfp.status).toBe('not_integrated');
  });
});
