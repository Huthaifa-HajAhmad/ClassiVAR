import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Assessment } from '../../lib/types';
import { REAL_RYR1_CASE, SAMPLE_CRITERIA } from '../../test-fixtures/realCase';

vi.mock('../../pkg/classivar_wasm.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../pkg/classivar_wasm.js')>()),
  report_history_json: () => {
    throw new Error('WASM history error');
  },
}));

import { ResultStep } from './ResultStep';

const PEAK16_FINAL12: Assessment = {
  status: 'UNVERIFIED rules v0.19.0-draft',
  points: 12,
  classification: 'Pathogenic',
  reasons: ['Scored from evidence.'],
  items: [
    { code: 'PVS1', points: 8, counted: true },
    { code: 'PS1', points: 4, counted: true },
    { code: 'PS4', points: 4, counted: true },
    { code: 'BS1', points: -4, counted: true },
  ],
  warnings: [],
  classMinPoints: { likelyBenign: -6, vus: 0, likelyPathogenic: 6, pathogenic: 10 },
};

describe('ResultStep safety and visualization parity', () => {
  it('prints a clean separator instead of "?" and falls back safely on timeline errors', () => {
    render(
      <ResultStep
        list={SAMPLE_CRITERIA}
        commit={() => null}
        caseFile={REAL_RYR1_CASE}
        assessment={PEAK16_FINAL12}
        pictureMode="column"
        onChangePictureMode={vi.fn()}
        onSave={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );

    const printBlock = document.querySelector('.print-context')!;
    expect(printBlock.textContent).not.toContain(' ? ');
    expect(printBlock.textContent).toContain('·');
    expect(screen.getByText(/Could not score report history/i)).toBeInTheDocument();
    expect(screen.getByText('+16')).toBeInTheDocument();
    expect(screen.getByText('+10 P')).toBeInTheDocument();
  });

  it('titles the page Result and gives the class its own heading below it', () => {
    render(
      <ResultStep
        list={SAMPLE_CRITERIA}
        commit={() => null}
        caseFile={REAL_RYR1_CASE}
        assessment={PEAK16_FINAL12}
        pictureMode="column"
        onChangePictureMode={vi.fn()}
        onSave={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Result' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Pathogenic' })).toBeInTheDocument();
  });
});
