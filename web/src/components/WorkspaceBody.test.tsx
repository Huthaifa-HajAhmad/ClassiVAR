import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Assessment } from '../lib/types';
import { BUILTIN_CLASS_MIN_POINTS } from '../test-fixtures/variantIntake';
import { REAL_RYR1_CASE, SAMPLE_CRITERIA } from '../test-fixtures/realCase';
import { WorkspaceBody } from './WorkspaceBody';

const SCORED_ASSESSMENT: Assessment = {
  status: 'UNVERIFIED rules v0.19.0-draft',
  points: 12,
  classification: 'Pathogenic',
  reasons: ['Scored from real RYR1 VCEP criteria.'],
  items: [
    { code: 'PS4', points: 4, counted: true },
    { code: 'PP1', points: 4, counted: true },
    { code: 'PS3', points: 2, counted: true },
    { code: 'PM2', points: 1, counted: true },
    { code: 'PP3', points: 1, counted: true },
  ],
  warnings: [],
  classMinPoints: BUILTIN_CLASS_MIN_POINTS,
};

describe('WorkspaceBody shared layout', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('shows sticky case context with UNVERIFIED status and toggles interpretation panel', async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceBody
        step="criteria"
        caseFile={REAL_RYR1_CASE}
        assessment={SCORED_ASSESSMENT}
        criteriaList={SAMPLE_CRITERIA}
        pictureMode="dial"
        onChangePictureMode={vi.fn()}
        onTryChange={() => null}
        onSave={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );

    expect(screen.getByRole('region', { name: /case context/i })).toBeInTheDocument();
    expect(screen.getByText('CA024770')).toBeInTheDocument();
    const context = screen.getByRole('region', { name: /case context/i });
    expect(within(context).getByText(/RYR1-related myopathy \(MONDO:0100150\)/i)).toBeInTheDocument();
    expect(document.querySelector('.interp-width-label')).toBeNull();
    // Beside an open panel the summary shows only in a narrow window, where the panel moves below.
    expect(within(context).getByText('UNVERIFIED rules v0.19.0-draft').closest('.context-summary')).toHaveClass('only-narrow');
    expect(document.getElementById('btn-collapse-interp')).toBeNull();
    expect(document.getElementById('btn-strip-open-result')).toBeNull();
    expect(within(document.getElementById('interpretation-pane')!).getByText('UNVERIFIED rules v0.19.0-draft')).toBeInTheDocument();

    const toggle = document.getElementById('btn-context-toggle-interp')!;
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await user.click(toggle);
    expect(within(context).getByText('UNVERIFIED rules v0.19.0-draft').closest('.context-summary')).not.toHaveClass('only-narrow');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('.workspace')).toHaveClass('is-collapsed');
    expect(window.localStorage.getItem('classivar-interp-collapsed')).toBe('true');

    await user.click(document.getElementById('btn-expand-interp')!);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.querySelector('.workspace')).not.toHaveClass('is-collapsed');
  });

  it('says why a high point total is held at VUS when the gene link is doubtful', () => {
    render(
      <WorkspaceBody
        step="criteria"
        caseFile={{ ...REAL_RYR1_CASE, gene_decision: 'not_established' }}
        assessment={{ ...SCORED_ASSESSMENT, classification: 'Uncertain significance (VUS)' }}
        criteriaList={SAMPLE_CRITERIA}
        pictureMode="dial"
        onChangePictureMode={vi.fn()}
        onTryChange={() => null}
        onSave={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );
    expect(screen.getAllByText('Held at VUS: gene link doubtful')).toHaveLength(2);
  });

  it('supports keyboard resizing and reset with clamped bounds', async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceBody
        step="criteria"
        caseFile={REAL_RYR1_CASE}
        assessment={SCORED_ASSESSMENT}
        criteriaList={SAMPLE_CRITERIA}
        pictureMode="dial"
        onChangePictureMode={vi.fn()}
        onTryChange={() => null}
        onSave={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );

    const handle = screen.getByRole('separator', { name: /resize interpretation panel/i });
    expect(handle).toHaveAttribute('aria-valuenow', '332');

    handle.focus();
    await user.keyboard('{ArrowLeft}');
    expect(handle).toHaveAttribute('aria-valuenow', '352');

    await user.keyboard('{End}');
    expect(handle).toHaveAttribute('aria-valuenow', '520');

    await user.keyboard('{Home}');
    expect(handle).toHaveAttribute('aria-valuenow', '260');

    await user.keyboard('{Enter}');
    expect(handle).toHaveAttribute('aria-valuenow', '332');
    expect(window.localStorage.getItem('classivar-interp-width')).toBe('332');
  });

  it('preserves criteria view mode, group index, and unfinished editor draft across step navigation', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <WorkspaceBody
        step="criteria"
        caseFile={REAL_RYR1_CASE}
        assessment={SCORED_ASSESSMENT}
        criteriaList={SAMPLE_CRITERIA}
        pictureMode="dial"
        onChangePictureMode={vi.fn()}
        onTryChange={() => null}
        onSave={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );

    await user.click(document.getElementById('btn-criteria-all')!);
    await user.click(document.getElementById('btn-review-BA1')!);
    await user.type(document.getElementById('reason-BA1')!, 'Unfinished note');

    rerender(
      <WorkspaceBody
        step="evidence"
        caseFile={REAL_RYR1_CASE}
        assessment={SCORED_ASSESSMENT}
        criteriaList={SAMPLE_CRITERIA}
        pictureMode="dial"
        onChangePictureMode={vi.fn()}
        onTryChange={() => null}
        onSave={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );

    rerender(
      <WorkspaceBody
        step="criteria"
        caseFile={REAL_RYR1_CASE}
        assessment={SCORED_ASSESSMENT}
        criteriaList={SAMPLE_CRITERIA}
        pictureMode="dial"
        onChangePictureMode={vi.fn()}
        onTryChange={() => null}
        onSave={vi.fn()}
        onGoTo={vi.fn()}
      />,
    );

    expect(document.getElementById('btn-criteria-all')).toHaveAttribute('aria-pressed', 'true');
    expect(document.getElementById('reason-BA1')).toHaveValue('Unfinished note');
  });
});
