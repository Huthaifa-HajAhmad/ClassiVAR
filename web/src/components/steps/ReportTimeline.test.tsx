import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { criteria, initEngine } from '../../engine';
import type { CaseFile } from '../../lib/types';
import { engineBytes } from '../../test-fixtures/engineBytes';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { ReportTimeline } from './ReportTimeline';

const file: CaseFile = {
  ...REAL_RYR1_CASE,
  review: undefined,
  comparison_record: undefined,
  records: [{ label: 'Lab from 2016', year: 2016, class: 'vus', criteria: [] }],
};

describe('ReportTimeline', () => {
  beforeAll(async () => {
    await initEngine(await engineBytes());
  });

  it('accepts a strength that today is above the limit, because the report recorded it', async () => {
    const commit = vi.fn<(next: CaseFile) => string | null>(() => null);
    render(<ReportTimeline file={file} status="UNVERIFIED rules" list={criteria()} commit={commit} />);
    const user = userEvent.setup();
    await user.click(screen.getByText('Enter the criteria this report used'));
    await user.selectOptions(screen.getByLabelText('Criterion'), 'PM2');
    await user.selectOptions(screen.getByLabelText('Recorded strength'), 'moderate');
    expect(screen.getByRole('option', { name: "Moderate (above today's limit)" })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add to earlier report' }));
    expect(commit.mock.calls[0]?.[0].records[0]?.criteria).toEqual([{ code: 'PM2', strength: 'moderate' }]);
  });
});
