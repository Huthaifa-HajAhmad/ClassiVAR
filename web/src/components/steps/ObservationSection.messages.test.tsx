import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { MAX_OBSERVATIONS } from '../../lib/caseHelpers';
import type { CaseFile, Observation } from '../../lib/types';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { ObservationSection } from './ObservationSection';

const [KEPT] = REAL_RYR1_CASE.review!.observations as [Observation];
const withObservations = (observations: Observation[]): CaseFile => ({
  ...REAL_RYR1_CASE,
  review: { ...REAL_RYR1_CASE.review!, observations },
});
const byId = (id: string) => document.getElementById(id)!;

function open(initial: CaseFile, refusal: string | null = null) {
  const onChange = vi.fn();
  function Page() {
    const [file, setFile] = useState(initial);
    return (
      <ObservationSection
        caseFile={file}
        onChange={(next) => {
          onChange(next);
          if (!refusal) setFile(next);
          return refusal;
        }}
      />
    );
  }
  render(<Page />);
  return { user: userEvent.setup(), onChange };
}

async function add(user: ReturnType<typeof userEvent.setup>, finding: string) {
  await user.click(byId('btn-toggle-add-observation'));
  await user.type(byId('obs-finding'), finding);
  await user.click(byId('btn-add-observation'));
}

it('moves its one "add" button from the empty state to the header while the form is open', async () => {
  const { user } = open(withObservations([]));
  expect(screen.getByText('No observations kept yet')).toBeInTheDocument();
  expect(byId('btn-toggle-add-observation')).toHaveTextContent('Add manual observation');
  await user.click(byId('btn-toggle-add-observation'));
  expect(screen.queryByText('No observations kept yet')).toBeNull();
  expect(document.querySelectorAll('#btn-toggle-add-observation')).toHaveLength(1);
  expect(byId('btn-toggle-add-observation')).toHaveTextContent('Cancel');
  expect(byId('btn-toggle-add-observation')).toHaveAttribute('aria-expanded', 'true');
  await user.click(byId('btn-toggle-add-observation'));
  expect(document.getElementById('obs-finding')).toBeNull();
});

it('closes the form after adding, and ends the note when the form opens again', async () => {
  const { user, onChange } = open(withObservations([KEPT]));
  await add(user, 'A second finding');
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('heading', { name: 'Observations (2)' })).toBeInTheDocument();
  expect(document.getElementById('obs-finding')).toBeNull();
  expect(screen.getByText('Observation added. Criteria were not changed.')).toBeInTheDocument();
  await user.click(byId('btn-toggle-add-observation'));
  expect(screen.queryByText(/Observation added/)).toBeNull();
});

it('keeps the form with its text when the case refuses the observation', async () => {
  const { user } = open(withObservations([]), 'The engine refused this case.');
  await add(user, 'A finding');
  expect(screen.getByRole('alert')).toHaveTextContent('The engine refused this case.');
  expect(byId('obs-finding')).toHaveValue('A finding');
});

it('says that the same finding is already kept', async () => {
  const { user, onChange } = open(withObservations([KEPT]));
  await add(user, KEPT.finding);
  expect(screen.getByRole('alert')).toHaveTextContent('This observation is already kept in the case.');
  expect(onChange).not.toHaveBeenCalled();
});

it('offers no more observations at the limit', () => {
  open(withObservations(Array.from({ length: MAX_OBSERVATIONS }, (_, i) => ({ ...KEPT, finding: `Finding ${i}` }))));
  expect(byId('btn-toggle-add-observation')).toBeDisabled();
});

it('removes the observation of that row and shows its origin and codes', async () => {
  const { user, onChange } = open(withObservations([KEPT, { ...KEPT, finding: 'Second', codes: [] }]));
  expect(screen.getAllByText('Origin: documented')).toHaveLength(2);
  expect(screen.getByText('PS4')).toHaveClass('code-chip', 'neutral');
  await user.click(byId('btn-remove-obs-0'));
  expect((onChange.mock.lastCall![0] as CaseFile).review!.observations!.map((o) => o.finding)).toEqual(['Second']);
});
