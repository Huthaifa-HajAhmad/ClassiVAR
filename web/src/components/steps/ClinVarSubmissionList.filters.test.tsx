import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { MAX_RECORDS } from '../../lib/caseHelpers';
import type { SavedRecord } from '../../lib/types';
import { BRCA1_VCV17677_SUBMISSIONS } from '../../test-fixtures/clinvarBrca1';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { ClinVarSubmissionList } from './ClinVarSubmissionList';

const items = BRCA1_VCV17677_SUBMISSIONS.map((submission) => ({
  title: submission.accession,
  detail: submission.classification,
  submission,
}));
const byId = (id: string) => document.getElementById(id)!;
const shown = () => screen.queryAllByRole('checkbox').length;

function open(recordCount = 0) {
  const records: SavedRecord[] = Array.from({ length: recordCount }, (_, i) => ({
    label: `Lab ${i}`, year: 2024, class: 'vus', criteria: [],
  }));
  render(
    <ClinVarSubmissionList
      caseFile={{ ...REAL_RYR1_CASE, records }}
      items={items}
      source="ClinVar"
      fetchedOn="2026-12-21"
      onImportPlan={vi.fn(() => ({ ok: true, message: 'Imported.' }))}
      onKeepLookup={vi.fn()}
    />,
  );
  return userEvent.setup();
}

it('offers these filters, in this order', () => {
  open();
  const choices = (id: string) => [...(byId(id) as HTMLSelectElement).options].map((o) => `${o.value}: ${o.text}`);
  expect(choices('clinvar-filter-class')).toEqual([
    'all: All classes', 'classified: Classified (5-tier)', 'pathogenic: P / LP', 'vus: VUS', 'benign: B / LB',
    'unclassified: Unclassified',
  ]);
  expect(choices('clinvar-filter-condition')).toEqual([
    'all: All conditions', 'same: Same condition', 'different: Different condition', 'unknown: Condition unconfirmed',
  ]);
  expect(choices('clinvar-filter-status')).toEqual([
    'all: All statuses', 'importable: Importable', 'already_imported: Already imported', 'unclassified: Unclassified',
  ]);
});

it('filters by class, condition and status, each on its own', async () => {
  const user = open();
  expect(shown()).toBe(4);
  await user.selectOptions(screen.getByLabelText('Filter by ClinVar classification'), 'unclassified');
  expect(shown()).toBe(1);
  await user.selectOptions(screen.getByLabelText('Filter by ClinVar classification'), 'all');
  await user.selectOptions(screen.getByLabelText('Filter by import status'), 'already_imported');
  expect(shown()).toBe(0);
  expect(screen.getByText('No ClinVar submissions match the current filters.')).toBeInTheDocument();
  expect(byId('btn-clinvar-select-all')).toBeDisabled();
  await user.selectOptions(screen.getByLabelText('Filter by import status'), 'all');
  await user.selectOptions(screen.getByLabelText('Filter by condition match'), 'same');
  expect(shown()).toBe(0);
});

it('needs a selection before it can clear or import', async () => {
  const user = open();
  expect(byId('btn-clinvar-clear-sel')).toBeDisabled();
  expect(byId('btn-import-clinvar-selected')).toBeDisabled();
  expect(byId('btn-clinvar-select-all')).toHaveTextContent('Select importable (3)');
  await user.click(byId('btn-clinvar-select-all'));
  expect(byId('btn-import-clinvar-selected')).toHaveTextContent('Import selected (3)');
  await user.click(byId('btn-clinvar-clear-sel'));
  expect(byId('btn-import-clinvar-selected')).toHaveTextContent('Import selected (0)');
  expect(screen.queryByRole('note')).toBeNull();
});

it.each([
  [1, 'only 1 slot remain'],
  [2, 'only 2 slots remain'],
])('says that only the newest are kept when %i places are left', async (room, words) => {
  const user = open(MAX_RECORDS - room);
  await user.click(byId('btn-clinvar-select-all'));
  expect(screen.getByRole('note')).toHaveTextContent(`Selected 3 submissions, but ${words} (limit ${MAX_RECORDS}).`);
  expect(byId('btn-import-clinvar-selected')).toBeEnabled();
});

it('refuses an import into a full case and says why', async () => {
  const user = open(MAX_RECORDS);
  await user.click(byId('btn-clinvar-select-all'));
  expect(screen.getByRole('note')).toHaveTextContent(`already holds the maximum of ${MAX_RECORDS} lab reports`);
  expect(byId('btn-import-clinvar-selected')).toBeDisabled();
});
