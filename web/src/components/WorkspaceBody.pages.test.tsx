import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REAL_RYR1_CASE, SAMPLE_CRITERIA } from '../test-fixtures/realCase';
import { BUILTIN_CLASS_MIN_POINTS } from '../test-fixtures/variantIntake';
import type { StepId } from '../lib/types';
import { WorkspaceBody } from './WorkspaceBody';

/** One button that only the page of this step has. */
const PAGE_BUTTONS: Record<StepId, string> = {
  variant: 'btn-next-condition',
  condition: 'btn-next-evidence',
  evidence: 'btn-next-criteria',
  criteria: 'btn-criteria-all',
  result: 'btn-result-save',
};
const STEPS = Object.keys(PAGE_BUTTONS) as StepId[];
const byId = (id: string) => document.getElementById(id);

function open(step: StepId) {
  const onGoTo = vi.fn();
  const onSave = vi.fn();
  render(
    <WorkspaceBody
      step={step}
      caseFile={REAL_RYR1_CASE}
      assessment={{
        status: 'UNVERIFIED rules v0.18.0-draft', points: 1, classification: 'Uncertain significance (VUS)',
        reasons: [], items: [{ code: 'PM2', points: 1, counted: true }], warnings: [],
        classMinPoints: BUILTIN_CLASS_MIN_POINTS,
      }}
      criteriaList={SAMPLE_CRITERIA}
      pictureMode="dial"
      onChangePictureMode={vi.fn()}
      onTryChange={() => null}
      onSave={onSave}
      onGoTo={onGoTo}
    />,
  );
  return { onGoTo, onSave };
}

describe('WorkspaceBody pages', () => {
  beforeEach(() => window.localStorage.clear());

  it.each(STEPS)('shows only the page of the step "%s"', (step) => {
    open(step);
    const shown = STEPS.filter((other) => byId(PAGE_BUTTONS[other]));
    expect(shown).toEqual([step]);
    const isResult = step === 'result';
    expect(Boolean(byId('interpretation-pane'))).toBe(!isResult);
    expect(document.querySelector('.workspace')!.classList.contains('is-single-column')).toBe(isResult);
  });

  it('connects the page buttons to the step change and the save', async () => {
    const user = userEvent.setup();
    const { onGoTo } = open('evidence');
    await user.click(byId('btn-next-criteria')!);
    expect(onGoTo).toHaveBeenCalledWith('criteria');
  });

  it('saves from the result page', async () => {
    const { onSave } = open('result');
    await userEvent.setup().click(byId('btn-result-save')!);
    expect(onSave).toHaveBeenCalledOnce();
  });

  it('opens the side panel as it was left, and the result page stays one column', () => {
    window.localStorage.setItem('classivar-interp-width', '400');
    window.localStorage.setItem('classivar-interp-collapsed', 'true');
    open('evidence');
    const workspace = document.querySelector<HTMLElement>('.workspace')!;
    expect(workspace.style.getPropertyValue('--interp-width')).toBe('400px');
    expect(workspace).toHaveClass('is-collapsed');
    cleanup();
    open('result');
    expect(document.querySelector('.workspace')).not.toHaveClass('is-collapsed');
  });
});
