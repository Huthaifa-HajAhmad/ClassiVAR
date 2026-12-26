import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { clearLookupCache } from '../../lib/api';
import type { CaseFile } from '../../lib/types';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { LabReportsSection } from './LabReportsSection';

const NO_IDENTITY: CaseFile = { ...REAL_RYR1_CASE, identity: null, records: [] };
const byId = (id: string) => document.getElementById(id);

function open(initial: CaseFile, props: Partial<Parameters<typeof LabReportsSection>[0]> = {}) {
  function Page() {
    const [file, setFile] = useState(initial);
    return <LabReportsSection caseFile={file} onChange={setFile} onKeepLookup={vi.fn()} {...props} />;
  }
  render(<Page />);
  return userEvent.setup();
}

beforeEach(() => clearLookupCache());

it('starts empty without a ClinVar id and opens the lookup on request', async () => {
  const user = open(NO_IDENTITY);
  expect(screen.getByText('No lab reports in this case yet')).toBeInTheDocument();
  expect(byId('clinvar-section')).toBeNull();
  await user.click(byId('btn-show-clinvar-lookup')!);
  expect(byId('clinvar-section')).not.toBeNull();
  expect(byId('clinvar-id-input')).toHaveValue('');
  expect(screen.queryByText('No lab reports in this case yet')).toBeNull();
  expect(byId('btn-toggle-manual-lab')).toHaveTextContent('Add manual lab report');

  await user.type(byId('clinvar-id-input')!, '65979');
  await user.clear(byId('clinvar-id-input')!);
  expect(byId('clinvar-section')).not.toBeNull();
});

it('says when the checked allele has no ClinVar id', () => {
  open({ ...NO_IDENTITY, identity: { ...REAL_RYR1_CASE.identity!, clinvar_variation: null } });
  expect(screen.getByText('No ClinVar variation ID was reported for this allele')).toBeInTheDocument();
});

it('opens and closes the manual form from the empty state', async () => {
  const user = open(NO_IDENTITY);
  await user.click(byId('btn-toggle-manual-lab')!);
  expect(byId('lab-name-input')).not.toBeNull();
  expect(byId('btn-toggle-manual-lab')).toHaveTextContent('Cancel');
  expect(byId('btn-toggle-manual-lab')).toHaveAttribute('aria-expanded', 'true');
  await user.type(byId('lab-name-input')!, 'Lab X');
  await user.click(byId('btn-toggle-manual-lab')!);
  expect(screen.getByText('No lab reports in this case yet')).toBeInTheDocument();
  await user.click(byId('btn-toggle-manual-lab')!);
  expect(byId('lab-name-input')).toHaveValue('Lab X');
});

it('closes the form after saving, and ends the note when the form opens again', async () => {
  const user = open(NO_IDENTITY);
  await user.click(byId('btn-toggle-manual-lab')!);
  await user.type(byId('lab-name-input')!, 'Lab X');
  await user.click(byId('btn-add-record')!);
  expect(byId('lab-name-input')).toBeNull();
  expect(screen.getByRole('heading', { name: 'Lab reports (1)' })).toBeInTheDocument();
  expect(screen.getByText('Lab report saved as a record for comparison.')).toBeInTheDocument();
  await user.click(byId('btn-toggle-manual-lab')!);
  expect(screen.queryByText(/Lab report saved/)).toBeNull();
});

it('uses the ClinVar id and the rule status of the page when it gets them', async () => {
  const onClinvarIdChange = vi.fn();
  const user = open(REAL_RYR1_CASE, { clinvarId: '17677', onClinvarIdChange, ruleStatus: 'UNVERIFIED rules v9' });
  expect(byId('clinvar-id-input')).toHaveValue('17677');
  expect(screen.getAllByText('UNVERIFIED rules v9')).toHaveLength(1 + REAL_RYR1_CASE.records.length);
  await user.type(byId('clinvar-id-input')!, '1');
  expect(onClinvarIdChange).toHaveBeenCalledExactlyOnceWith('176771');
  expect(byId('clinvar-id-input')).toHaveValue('17677');
});

it('names the rules of the case as unverified when it gets no rule status', () => {
  open(REAL_RYR1_CASE);
  expect(screen.getAllByText('UNVERIFIED rules v0.19.0-draft')).toHaveLength(1 + REAL_RYR1_CASE.records.length);
  expect(byId('clinvar-id-input')).toHaveValue('65979');
});
