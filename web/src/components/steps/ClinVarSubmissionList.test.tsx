import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BRCA1_VCV17677_SUBMISSIONS } from '../../test-fixtures/clinvarBrca1';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { ClinVarSubmissionList } from './ClinVarSubmissionList';

const items = BRCA1_VCV17677_SUBMISSIONS.map((submission) => ({
  title: submission.accession,
  detail: submission.classification,
  submission,
}));

describe('ClinVarSubmissionList', () => {
  it('opens in a short page, counts every row, and keeps the selection of rows that are not shown', async () => {
    const user = userEvent.setup();
    render(
      <ClinVarSubmissionList
        caseFile={{ ...REAL_RYR1_CASE, records: [] }}
        items={items}
        source="ClinVar"
        fetchedOn="2026-12-21"
        pageSize={2}
        onImportPlan={vi.fn(() => ({ ok: true, message: 'Imported.' }))}
        onKeepLookup={vi.fn()}
      />,
    );
    expect(screen.getByText(/4 submissions · 4 match the filters/)).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);

    await user.click(document.getElementById('btn-clinvar-select-all')!);
    const selected = document.getElementById('btn-import-clinvar-selected')!.textContent;
    await user.click(screen.getByRole('button', { name: 'Show 2 more' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
    await user.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(document.getElementById('btn-import-clinvar-selected')).toHaveTextContent(selected ?? '');

    await user.click(document.getElementById('btn-import-clinvar-selected')!);
    expect(screen.getByText('Imported.')).toHaveAttribute('role', 'status');
  });
});
