import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Assessment, StepId } from '../lib/types';
import { BUILTIN_CLASS_MIN_POINTS } from '../test-fixtures/variantIntake';
import { PageFrame } from './PageFrame';

const NOTHING_COUNTED: Assessment = {
  status: 'UNVERIFIED rules', points: 0, classification: null, reasons: [], items: [], warnings: [],
  classMinPoints: BUILTIN_CLASS_MIN_POINTS,
};

function printed(change: Partial<Assessment>, step: StepId = 'evidence') {
  render(<PageFrame step={step} assessment={{ ...NOTHING_COUNTED, ...change }} onGoTo={vi.fn()}>Body</PageFrame>);
  return screen.queryByLabelText('Current assessment summary');
}

describe('the printed summary of a page', () => {
  it.each<[string, Partial<Assessment>]>([
    ['No class yet', {}],
    ['Class withheld', { items: [{ code: 'PM2', points: 1, counted: true }] }],
    ['Likely pathogenic+7 pts', { classification: 'Likely pathogenic', points: 7 }],
  ])('says "%s", always with the status of the rules', (text, change) => {
    expect(printed(change)).toHaveTextContent(`${text}UNVERIFIED rules`);
  });

  it('colours the class', () => {
    printed({ classification: 'Likely pathogenic', points: 7 });
    expect(screen.getByText('Likely pathogenic')).toHaveClass('class-badge', 'likely_pathogenic');
  });

  it('is left out on the result page, which shows the class itself', () => {
    expect(printed({}, 'result')).toBeNull();
  });
});
