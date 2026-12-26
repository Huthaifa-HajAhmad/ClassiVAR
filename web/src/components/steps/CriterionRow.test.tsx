import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { Criterion } from '../../lib/types';
import { SAMPLE_CRITERIA } from '../../test-fixtures/realCase';
import { CriterionRow } from './CriterionRow';

type RowProps = Parameters<typeof CriterionRow>[0];
const criterion = (code: string): Criterion => SAMPLE_CRITERIA.find((c) => c.code === code)!;
const byId = (id: string) => document.getElementById(id);

function open(code: string, props: Partial<RowProps> = {}) {
  const row = (extra: Partial<RowProps>) => (
    <CriterionRow visible criterion={criterion(code)} onApply={() => null} onRemove={vi.fn()} onDecision={vi.fn()} {...props} {...extra} />
  );
  const { rerender } = render(row({}));
  return { user: userEvent.setup(), again: (extra: Partial<RowProps>) => rerender(row(extra)) };
}

const STRONG = { code: 'PS4', strength: 'strong' as const, reason: 'Six families' };

it.each<[string, string, Partial<RowProps>]>([
  ['Applied · Strong · +4 points', 'PS4', { applied: STRONG, countedPoints: 4, isCounted: true }],
  ['Applied · Strong', 'PS4', { applied: STRONG }],
  ['Listed · Strong · not counted', 'PS4', { applied: STRONG, countedPoints: 0, isCounted: false }],
  ['Applied · Strong', 'PS4', { applied: STRONG, decision: 'deferred' }],
  ['Does not apply', 'PS4', { decision: 'does_not_apply' }],
  ['Deferred · still open', 'PS4', { decision: 'deferred' }],
  ['Reference only (not counted in new assessments)', 'PP5', {}],
])('says "%s"', (words, code, props) => {
  open(code, props);
  const line = document.querySelector('.t-caption.strong.ink')!.textContent;
  expect(line.replace(/ pts?$| points?$/, '')).toBe(words.replace(/ points?$/, ''));
});

it('marks an applied criterion with its direction, sign and reason', () => {
  open('PS4', { applied: STRONG, rivals: ['BA1'] });
  expect(byId('crit-row-PS4')).toHaveClass('crit-row', 'applied-p');
  expect(screen.getByLabelText('PS4, pathogenic')).toHaveTextContent('+ PS4');
  expect(screen.getByLabelText('PS4, pathogenic')).toHaveClass('pathogenic');
  expect(screen.getByText('Reason: Six families')).toBeInTheDocument();
  expect(screen.queryByText(/Cannot be used/)).toBeNull();
});

it('keeps an open criterion neutral and names what excludes it', () => {
  open('BA1', { rivals: ['PM2', 'PS4'] });
  expect(byId('crit-row-BA1')!.className).toBe('crit-row');
  expect(screen.getByLabelText('BA1, benign')).toHaveTextContent('− BA1');
  expect(screen.getByLabelText('BA1, benign')).toHaveClass('neutral');
  expect(screen.getByText(/^Cannot be used with applied PM2 .*PS4\.$/)).toBeInTheDocument();
  expect(document.querySelector('.t-caption.strong.ink')).toBeNull();
});

it('hides a row that is not in view, but keeps its open editor and the text in it', async () => {
  const { user, again } = open('PS4');
  await user.click(byId('btn-review-PS4')!);
  await user.type(byId('reason-PS4')!, 'Half');
  again({ visible: false });
  expect(byId('crit-row-PS4')).toHaveStyle({ display: 'none' });
  expect(byId('reason-PS4')).toHaveValue('Half');
  again({ visible: true });
  await user.click(byId('btn-cancel-PS4')!);
  expect(byId('reason-PS4')).toBeNull();
  again({ visible: false });
  expect(byId('crit-row-PS4')).toBeNull();
});

it('lets the page hold the open editor: opening saves it, closing clears it', async () => {
  const onUpdateDraft = vi.fn();
  const onClearDraft = vi.fn();
  const { user, again } = open('PS4', { onUpdateDraft, onClearDraft });
  await user.click(byId('btn-review-PS4')!);
  expect(onUpdateDraft).toHaveBeenCalledExactlyOnceWith({ expanded: true });
  again({ draft: { expanded: true } });
  await user.click(byId('btn-apply-PS4')!);
  expect(onClearDraft).toHaveBeenCalledTimes(1);
  expect(onUpdateDraft).toHaveBeenCalledTimes(1);
  again({ draft: { expanded: false } });
  expect(byId('reason-PS4')).toBeNull();
});
