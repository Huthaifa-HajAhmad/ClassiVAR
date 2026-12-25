import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initEngine, type CaseFile } from '../engine';
import { updateConditionWithDependencies } from '../lib/caseHelpers';
import { TYPING_PAUSE_MS } from '../lib/typedField';
import { engineBytes } from '../test-fixtures/engineBytes';
import { useCaseSession } from './useCaseSession';

type Hook = { current: ReturnType<typeof useCaseSession> };
type Edit = (file: CaseFile, text: string) => CaseFile;

const typeVariant: Edit = (file, variant) => ({ ...file, variant, identity: null });
const typeGene: Edit = (file, gene) => ({ ...file, gene, gene_decision: 'not_decided' });
const typeCondition: Edit = (file, name) =>
  updateConditionWithDependencies(file, { name, inheritance: file.condition?.inheritance ?? 'unknown' });

function type(hook: Hook, edit: Edit, text: string) {
  for (let end = 1; end <= text.length; end += 1) {
    act(() => {
      hook.current.commitCase(edit(hook.current.session!.caseFile, text.slice(0, end)));
    });
  }
}

const file = (hook: Hook) => hook.current.session!.caseFile;

async function startedSession(): Promise<Hook> {
  const { result } = renderHook(() => useCaseSession());
  await waitFor(() => expect(result.current.engineReady).toBe(true));
  act(() => result.current.startNewCase());
  return result;
}

describe('undo after typing', () => {
  beforeAll(async () => {
    await initEngine(await engineBytes());
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('takes back a whole typed text, one text box at a time', async () => {
    const hook = await startedSession();
    type(hook, typeVariant, 'NM_000540.3:c.14582G>A');
    type(hook, typeGene, 'RYR1');
    type(hook, typeCondition, 'Malignant hyperthermia');

    act(() => hook.current.undo?.());
    expect(file(hook).condition).toBeNull();
    expect(file(hook).gene).toBe('RYR1');
    act(() => hook.current.undo?.());
    expect(file(hook).gene).toBe('');
    expect(file(hook).variant).toBe('NM_000540.3:c.14582G>A');
    act(() => hook.current.undo?.());
    expect(file(hook).variant).toBe('');
    expect(hook.current.undo).toBeUndefined();

    act(() => hook.current.redo?.());
    expect(file(hook).variant).toBe('NM_000540.3:c.14582G>A');
  });

  it('starts a new step after a pause', async () => {
    const hook = await startedSession();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    type(hook, typeGene, 'RYR');
    clock.mockReturnValue(1_000_000 + TYPING_PAUSE_MS);
    act(() => {
      hook.current.commitCase(typeGene(file(hook), 'RYR1'));
    });
    act(() => hook.current.undo?.());
    expect(file(hook).gene).toBe('RYR');
  });

  it('keeps the first text after the rules change as its own step', async () => {
    const hook = await startedSession();
    type(hook, typeGene, 'RYR');
    act(() => {
      hook.current.commitCase({ ...file(hook), gene: 'RYR1', rule_set: { ...file(hook).rule_set } });
    });
    act(() => {
      hook.current.commitCase(typeGene(file(hook), 'RYR12'));
    });
    act(() => hook.current.undo?.());
    expect(file(hook).gene).toBe('RYR1');
  });

  it('never merges typing with a choice made in between', async () => {
    const hook = await startedSession();
    type(hook, typeCondition, 'Malignant');
    act(() => {
      hook.current.commitCase({
        ...file(hook),
        condition: { name: 'Malignant hyperthermia', mondo: 'MONDO:0018493', inheritance: 'autosomal_dominant' },
      });
    });
    act(() => hook.current.undo?.());
    expect(file(hook).condition?.name).toBe('Malignant');
  });
});
