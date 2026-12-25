import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initEngine } from '../../engine';
import type { CaseFile, SavedRecord } from '../../lib/types';
import { engineBytes } from '../../test-fixtures/engineBytes';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { ReportComparison } from './ReportComparison';

const STATUS = 'UNVERIFIED rules';
const withoutCriteria: SavedRecord = { label: 'Lab from 2016', year: 2016, class: 'vus', criteria: [] };
const withCriteria: SavedRecord = {
  label: 'Lab from 2020', year: 2020, class: 'vus', criteria: [{ code: 'PS4', strength: 'strong' }],
};

function caseWith(records: SavedRecord[]): CaseFile {
  return { ...REAL_RYR1_CASE, review: undefined, comparison_record: undefined, records };
}

function show(file: CaseFile) {
  const commit = vi.fn<(next: CaseFile) => string | null>(() => null);
  const view = render(<ReportComparison file={file} status={STATUS} commit={commit} />);
  return { commit, view };
}

describe('ReportComparison', () => {
  beforeAll(async () => {
    await initEngine(await engineBytes());
  });

  it('says how the class differs from the latest report, with the rule status and each change', () => {
    show(caseWith([withoutCriteria, withCriteria]));
    const card = screen.getByRole('region', { name: 'Why today differs from an earlier report' });
    expect(card).toHaveTextContent('Higher class today');
    expect(card).toHaveTextContent('Lab from 2020');
    expect(card).toHaveTextContent(STATUS);
    expect(within(card).getAllByRole('listitem').length).toBeGreaterThan(0);
  });

  it('does not invent changes when the report lists no criteria', () => {
    show(caseWith([withoutCriteria]));
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.getByText(/cannot say what changed/)).toBeInTheDocument();
  });

  it('saves the chosen report in the case, and can go back to the latest', async () => {
    const file = caseWith([withoutCriteria, withCriteria]);
    const { commit, view } = show(file);
    await userEvent.selectOptions(screen.getByLabelText('Compare with'), 'Lab from 2016 · 2016');
    const chosen = commit.mock.calls[0]?.[0];
    expect(chosen?.comparison_record).toBe(0);
    view.rerender(<ReportComparison file={chosen ?? file} status={STATUS} commit={commit} />);
    await userEvent.selectOptions(screen.getByLabelText('Compare with'), 'Latest report');
    expect(commit.mock.calls[1]?.[0].comparison_record).toBeUndefined();
  });

  it('names an unknown date, and shows the latest report when the saved choice cannot be compared', () => {
    const other: SavedRecord = {
      ...withCriteria, condition: { name: 'Malignant hyperthermia', mondo: 'MONDO:0007783', inheritance: 'unknown' },
    };
    const file = caseWith([other, { ...withoutCriteria, year: null }, withCriteria]);
    file.condition = { name: 'RYR1-related myopathy', mondo: 'MONDO:0100150', inheritance: 'unknown' };
    show({ ...file, comparison_record: 0 });
    expect(screen.getByRole('option', { name: 'Lab from 2016 · Date unknown' })).toBeInTheDocument();
    expect(screen.getByLabelText('Compare with')).toHaveDisplayValue('Latest report');
  });

  it('says so when the criteria are the same, and calls the verdict a candidate', () => {
    const file = caseWith([{ ...withCriteria, criteria: REAL_RYR1_CASE.today }]);
    show(file);
    expect(screen.getByText('No differences from this report.')).toBeInTheDocument();
    expect(screen.getByText(/not a decision/)).toBeInTheDocument();
  });

  it('names no action that the browser does not have', () => {
    show({ ...caseWith([withCriteria]), today: [] });
    expect(screen.getByText('Apply your evidence to get a verdict.')).toBeInTheDocument();
  });

  it('shows nothing for a case without reports', () => {
    show(caseWith([]));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});
