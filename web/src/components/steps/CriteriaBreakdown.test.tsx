import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Assessment, CaseFile } from '../../lib/types';
import { REAL_RYR1_CASE, SAMPLE_CRITERIA } from '../../test-fixtures/realCase';
import { CriteriaBreakdown } from './CriteriaBreakdown';

const PVS1_TITLE = SAMPLE_CRITERIA.find((c) => c.code === 'PVS1')!.title;

const CASE: CaseFile = {
  ...REAL_RYR1_CASE,
  today: [
    { code: 'PVS1', strength: 'very_strong', situation: 'nmd_predicted' },
    { code: 'PS4', strength: 'strong', reason: 'Two expert-panel reports' },
    { code: 'PP3', strength: 'supporting' },
    { code: 'PM2', strength: 'supporting' },
  ],
};

const ASSESSMENT: Assessment = {
  status: 'UNVERIFIED rules',
  points: 13,
  classification: 'Pathogenic',
  reasons: [],
  items: [
    { code: 'PVS1', points: 8, counted: true },
    { code: 'PS4', points: 4, counted: true },
    { code: 'PP3', points: 1, counted: true },
    { code: 'PM2', points: 0, counted: false },
  ],
  warnings: [],
  classMinPoints: { likelyBenign: -6, vus: 0, likelyPathogenic: 6, pathogenic: 10 },
};

function renderBreakdown(assessment: Assessment = ASSESSMENT) {
  render(<CriteriaBreakdown list={SAMPLE_CRITERIA} caseFile={CASE} assessment={assessment} />);
  return screen.getByRole('table');
}

describe('CriteriaBreakdown', () => {
  it('is a real table whose column headers are scoped', () => {
    const table = renderBreakdown();
    const headers = within(table).getAllByRole('columnheader');
    expect(headers.map((th) => th.textContent)).toEqual(['Criterion', 'Strength', 'Points', 'Reason']);
    for (const th of headers) expect(th).toHaveAttribute('scope', 'col');
  });

  it('names each criterion with its title and its strength from the case', () => {
    const table = renderBreakdown();
    const pvs1 = within(table).getByRole('rowheader', { name: new RegExp(PVS1_TITLE) });
    expect(pvs1).toHaveTextContent('PVS1');
    const row = pvs1.closest('tr')!;
    expect(within(row).getByText('Very strong')).toBeInTheDocument();
    expect(within(row).getByText('+8')).toBeInTheDocument();
  });

  it('shows the reason the curator recorded, or the guide answer when there is one', () => {
    const table = renderBreakdown();
    expect(within(table).getByText('Predicted to undergo NMD')).toBeInTheDocument();
    expect(within(table).getByText('Two expert-panel reports')).toBeInTheDocument();
    expect(within(table).getAllByText('No reason recorded')).toHaveLength(2);
  });

  it('states when a criterion is not counted', () => {
    const table = renderBreakdown();
    const pm2 = within(table).getByRole('rowheader', { name: /PM2/ }).closest('tr')!;
    expect(within(pm2).getByText('Not counted')).toBeInTheDocument();
  });

  it('ends with a total equal to the class points', () => {
    const table = renderBreakdown();
    const total = within(table).getByRole('rowheader', { name: 'Total' }).closest('tr')!;
    expect(within(total).getByText('+13')).toBeInTheDocument();
  });

  it('says so when no criterion is applied', () => {
    render(<CriteriaBreakdown list={SAMPLE_CRITERIA} caseFile={CASE} assessment={{ ...ASSESSMENT, items: [] }} />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('No criteria applied yet.')).toBeInTheDocument();
  });
});
