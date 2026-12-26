import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { Criterion, Strength } from '../../lib/types';
import type { CriterionDetail, RuleSource } from '../../reviewEngine';
import { SAMPLE_CRITERIA } from '../../test-fixtures/realCase';
import { CriterionEditor } from './CriterionEditor';

type EditorProps = Parameters<typeof CriterionEditor>[0];
const criterion = (code: string): Criterion => SAMPLE_CRITERIA.find((c) => c.code === code)!;
const box = (name: string, code = 'PVS1') => document.getElementById(`${name}-${code}`)!;
const engineSays = (strength: Strength | null, reason: string | null = null) =>
  vi.fn<NonNullable<EditorProps['checkGuide']>>(() => ({ strength, reason }));

function open(props: Partial<EditorProps> & { criterion: Criterion }) {
  const calls = { onApply: vi.fn<EditorProps['onApply']>(() => null), onDone: vi.fn(), onCancel: vi.fn(), onUpdateDraft: vi.fn() };
  render(<CriterionEditor {...calls} {...props} />);
  return { user: userEvent.setup(), ...calls };
}

it('starts from the applied criterion, and unfinished input wins over it', () => {
  const initialApplied = { code: 'PVS1', strength: 'strong' as const, gene_level: 'lof_established', situation: 'nmd_predicted', reason: 'Saved' };
  open({ criterion: criterion('PVS1'), initialApplied, draft: { expanded: true, reason: '', situation: 'skipping_inframe_gt10' } });
  expect(box('strength')).toHaveValue('strong');
  expect(box('gene-level')).toHaveValue('lof_established');
  expect(box('guide')).toHaveValue('skipping_inframe_gt10');
  expect(box('reason')).toHaveValue('');
});

it('starts a new criterion at its default strength with nothing answered', () => {
  open({ criterion: criterion('PVS1') });
  expect(box('strength')).toHaveValue('very_strong');
  expect(box('gene-level')).toHaveValue('');
  expect(box('guide')).toHaveValue('');
});

it('takes the strength from the engine when an answer changes, and saves the unfinished input', async () => {
  const checkGuide = engineSays('moderate');
  const { user, onUpdateDraft } = open({ criterion: criterion('PVS1'), checkGuide });
  await user.selectOptions(box('gene-level'), 'lof_established');
  expect(checkGuide).not.toHaveBeenCalled();
  expect(box('strength')).toHaveValue('very_strong');

  await user.selectOptions(box('guide'), 'nmd_predicted');
  expect(checkGuide).toHaveBeenLastCalledWith('PVS1', 'nmd_predicted', 'lof_established');
  expect(box('strength')).toHaveValue('moderate');
  expect(screen.getByRole('status')).toHaveTextContent('Engine strength: Moderate');
  await user.type(box('reason'), 'x');
  const draft = Object.assign({}, ...onUpdateDraft.mock.calls.flat()) as object;
  expect(draft).toEqual({ geneLevel: 'lof_established', situation: 'nmd_predicted', strength: 'moderate', reason: 'x' });
});

it('asks the engine again when only the gene-level answer changes', async () => {
  const checkGuide = engineSays('supporting');
  const { user } = open({ criterion: criterion('PVS1'), checkGuide, draft: { expanded: true, situation: 'nmd_predicted' } });
  expect(checkGuide).toHaveBeenLastCalledWith('PVS1', 'nmd_predicted', null);
  await user.selectOptions(box('gene-level'), 'lof_haploinsufficient_lower');
  expect(checkGuide).toHaveBeenLastCalledWith('PVS1', 'nmd_predicted', 'lof_haploinsufficient_lower');
  expect(box('strength')).toHaveValue('supporting');
});

it.each([
  ['gives the reason of the engine', 'Loss of function is not a mechanism.', 'Loss of function is not a mechanism.'],
  ['says so when the engine gives no reason', null, 'This combination does not apply.'],
])('leaves the strength alone when the answers do not apply: %s', async (_title, reason, words) => {
  const { user } = open({ criterion: criterion('PVS1'), checkGuide: engineSays(null, reason) });
  await user.selectOptions(box('guide'), 'skipping_inframe_lt10');
  expect(box('strength')).toHaveValue('very_strong');
  expect(screen.getByRole('status')).toHaveTextContent(words);
});

it('uses the strength of the guide answer when the engine cannot be asked', async () => {
  const { user } = open({ criterion: criterion('PVS1'), checkGuide: () => null });
  await user.selectOptions(box('guide'), 'skipping_inframe_gt10');
  expect(box('strength')).toHaveValue('strong');
  await user.selectOptions(box('guide'), '');
  expect(box('strength')).toHaveValue('strong');
  expect(screen.queryByRole('status')).toBeNull();
});

it.each<[string, EditorProps['checkGuide'], string]>([
  ['from the engine', engineSays('strong'), 'nmd_predicted'],
  ['from the guide answer', undefined, 'skipping_inframe_gt10'],
])('never sets a strength that the criterion does not allow: %s', async (_title, checkGuide, answer) => {
  const { user, onUpdateDraft } = open({
    criterion: { ...criterion('PVS1'), strengths: ['very_strong', 'supporting'] },
    checkGuide,
    draft: { expanded: true, strength: 'supporting' },
  });
  await user.selectOptions(box('guide'), answer);
  expect(box('strength')).toHaveValue('supporting');
  expect(onUpdateDraft).toHaveBeenCalledExactlyOnceWith({ situation: answer });
});

it('applies all answers and then closes', async () => {
  const { user, onApply, onDone } = open({ criterion: criterion('PVS1'), checkGuide: engineSays('strong') });
  await user.selectOptions(box('gene-level'), 'lof_established');
  await user.selectOptions(box('guide'), 'nmd_predicted');
  await user.type(box('reason'), ' Exon 5 ');
  await user.click(box('btn-apply'));
  expect(onApply).toHaveBeenCalledExactlyOnceWith({
    code: 'PVS1', strength: 'strong', gene_level: 'lof_established', situation: 'nmd_predicted', reason: 'Exon 5',
  });
  expect(onDone).toHaveBeenCalledTimes(1);
});

it('stays open and says why when an answer is missing or the case refuses it', async () => {
  const onApply = vi.fn(() => 'The engine refused this case.');
  const { user, onDone, onCancel } = open({ criterion: criterion('PVS1'), onApply });
  await user.click(box('btn-apply'));
  expect(screen.getByRole('alert')).toHaveTextContent(/PVS1/);
  expect(onApply).not.toHaveBeenCalled();
  await user.selectOptions(box('gene-level'), 'lof_established');
  await user.selectOptions(box('guide'), 'nmd_predicted');
  await user.click(box('btn-apply'));
  expect(screen.getByRole('alert')).toHaveTextContent('The engine refused this case.');
  expect(onDone).not.toHaveBeenCalled();
  await user.click(box('btn-cancel'));
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it('warns about a criterion ClinGen recommends against, and asks no guide questions without guides', () => {
  open({ criterion: criterion('PP5') });
  expect(screen.getByRole('note')).toHaveTextContent('ClinGen recommends against counting PP5.');
  expect(document.getElementById('guide-PP5')).toBeNull();
  expect(document.getElementById('gene-level-PP5')).toBeNull();
});

it.each([
  ['the source of the strength', 'b', 'Second paper'],
  ['the source of the criterion', 'missing', 'First paper'],
])('cites %s', (_title, strengthSource, citation) => {
  const sources = [
    { id: 'a', citation: 'First paper', url: 'https://example.org/a' },
    { id: 'b', citation: 'Second paper', url: 'https://example.org/b' },
  ] as RuleSource[];
  const detail = { source: 'a', strengthSource, note: 'Read this first.', points: {}, geneLevels: [], guides: [] } as unknown as CriterionDetail;
  open({ criterion: criterion('PM2'), detail, sources });
  expect(screen.getByText(new RegExp(`^Source: ${citation}`))).toBeInTheDocument();
  expect(screen.getByText('Read this first.')).toBeInTheDocument();
});
