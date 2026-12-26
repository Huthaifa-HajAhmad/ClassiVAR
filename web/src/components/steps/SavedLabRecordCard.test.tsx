import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { SavedRecord } from '../../lib/types';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { SavedLabRecordCard } from './SavedLabRecordCard';

const [HYPERTHERMIA, MYOPATHY] = REAL_RYR1_CASE.records as [SavedRecord, SavedRecord];
const SOURCE = {
  accession: 'SCV000271320',
  review_status: 'criteria provided, single submitter',
  last_evaluated: '2022-11-23',
  stated_criteria: 'PS4, PVS1',
  narrative: 'Founder variant.',
  pubmed_ids: [],
  imported_on: '2026-12-20',
};
const byId = (id: string) => document.getElementById(id)!;

function open(record: SavedRecord, onSave: () => boolean | void = () => true) {
  const onRemove = vi.fn();
  render(
    <SavedLabRecordCard
      record={record}
      index={3}
      caseCondition={REAL_RYR1_CASE.condition}
      ruleStatus="UNVERIFIED rules v0.19.0-draft"
      reconstructedNoteCount={0}
      onRemove={onRemove}
      onSaveReconstruction={onSave}
    />,
  );
  return { user: userEvent.setup(), onRemove };
}

async function writeNote(user: ReturnType<typeof userEvent.setup>) {
  await user.click(byId('btn-reconstruct-record-3'));
  await user.type(byId('recon-text-3'), 'My reading.');
  await user.click(byId('recon-confirm-3'));
  await user.click(byId('btn-save-reconstruction-3'));
}

it('shows the class with the rule status, the year and the matching condition', () => {
  open(MYOPATHY);
  expect(document.querySelector('.class-badge.pathogenic')).not.toBeNull();
  expect(screen.getByText('UNVERIFIED rules v0.19.0-draft')).toBeInTheDocument();
  expect(screen.getByText('2026')).toBeInTheDocument();
  expect(screen.getByText('Same condition')).toBeInTheDocument();
  expect(screen.getByText('MONDO:0100150')).toBeInTheDocument();
});

it('says that a report for another condition is left out of the comparison', () => {
  open(HYPERTHERMIA);
  expect(screen.getByText('Different condition (MONDO IDs differ) · excluded from comparison')).toBeInTheDocument();
});

it('says what a report does not state', () => {
  open({ label: 'Lab X', year: null, class: null, criteria: [] });
  expect(screen.getByText('No class')).toBeInTheDocument();
  expect(screen.getByText('Date unknown')).toBeInTheDocument();
  expect(screen.getByText('Check condition')).toBeInTheDocument();
  expect(screen.queryByText(/^Condition:/)).toBeNull();
  expect(document.getElementById('btn-record-provenance-3')).toBeNull();
});

it('links the accession and opens where an imported report came from', async () => {
  const { user, onRemove } = open({ ...MYOPATHY, source: SOURCE });
  expect(screen.getByRole('link', { name: 'SCV000271320' })).toHaveAttribute('href', expect.stringContaining('ncbi.nlm.nih.gov'));
  const provenance = byId('btn-record-provenance-3');
  expect(provenance).toHaveTextContent('Provenance');
  await user.click(provenance);
  expect(provenance).toHaveTextContent('Hide provenance');
  expect(provenance).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText(/Founder variant/)).toBeInTheDocument();
  await user.click(provenance);
  expect(screen.queryByText(/Founder variant/)).toBeNull();
  await user.click(byId('btn-remove-record-3'));
  expect(onRemove).toHaveBeenCalledExactlyOnceWith(3);
});

it.each([
  ['closes the note once it is saved', true, false],
  ['keeps the text when the note was refused', false, true],
])('%s', async (_title, saved, stillOpen) => {
  const { user } = open(MYOPATHY, () => saved);
  await writeNote(user);
  expect(byId('btn-reconstruct-record-3')).toHaveAttribute('aria-expanded', String(stillOpen));
  expect((document.getElementById('recon-text-3') as HTMLTextAreaElement | null)?.value).toBe(stillOpen ? 'My reading.' : undefined);
});

it('closes the note on Cancel', async () => {
  const { user } = open(MYOPATHY);
  await user.click(byId('btn-reconstruct-record-3'));
  await user.click(byId('btn-cancel-reconstruction-3'));
  expect(document.getElementById('recon-text-3')).toBeNull();
});
