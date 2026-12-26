import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import type { CaseFile } from '../../lib/types';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { ObservationSection } from './ObservationSection';

function Harness() {
  const [file, setFile] = useState<CaseFile>({ ...REAL_RYR1_CASE, review: undefined });
  return (
    <>
      <button type="button" onClick={() => setFile({ ...REAL_RYR1_CASE, review: undefined })}>Undo</button>
      <ObservationSection caseFile={file} onChange={(next) => setFile(next)} />
    </>
  );
}

it.each(['Remove', 'Undo'])('drops the "added" note when the observation goes away: %s', async (button) => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(document.getElementById('btn-toggle-add-observation')!);
  await user.type(document.getElementById('obs-source')!, 'PMID 12059893');
  await user.type(document.getElementById('obs-finding')!, 'Seen in a family with malignant hyperthermia');
  await user.click(document.getElementById('btn-add-observation')!);
  expect(screen.getByText(/Observation added/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: button }));
  expect(screen.queryByText(/Observation added/)).not.toBeInTheDocument();
});
