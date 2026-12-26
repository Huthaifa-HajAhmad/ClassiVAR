import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as engine from '../engine';
import * as fileIo from '../lib/fileIo';
import { engineBytes } from '../test-fixtures/engineBytes';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { useCaseSession } from './useCaseSession';

vi.mock('../lib/fileIo', { spy: true });
vi.mock('../engine', { spy: true });

type Hook = { current: ReturnType<typeof useCaseSession> };

/** The published case, saved under exactly the rules of today: nothing to report on opening it. */
const caseOfToday = () => ({ ...REAL_RYR1_CASE, rule_set: engine.newCase().rule_set });

async function readySession(): Promise<Hook> {
  const { result } = renderHook(() => useCaseSession());
  await waitFor(() => expect(result.current.engineReady).toBe(true));
  return result;
}

const open = (hook: Hook, text: string, name = 'ryr1.classivar.json') =>
  act(() => hook.current.openCaseFile(new File([text], name)));

describe('what the case session reports', () => {
  beforeAll(async () => {
    await engine.initEngine(await engineBytes());
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('confirms an opened case and starts at the criteria when evidence is counted', async () => {
    const hook = await readySession();
    const text = engine.saveCase(caseOfToday());
    await open(hook, text);
    expect(hook.current.notice).toEqual({ kind: 'confirm', text: 'Opened ryr1.classivar.json.', lasting: false });
    expect(hook.current.step).toBe('criteria');
    expect(hook.current.dirty).toBe(false);
    expect(hook.current.generation).toBe(1);

    await open(hook, engine.saveCase({ ...caseOfToday(), today: [] }));
    expect(hook.current.step).toBe('variant');
    expect(hook.current.generation).toBe(2);
  });

  it('marks a restored copy as unsaved', async () => {
    const hook = await readySession();
    act(() => hook.current.restore(engine.saveCase(caseOfToday())));
    expect(hook.current.notice?.text).toBe('Restored local copy. Save to download it.');
    expect(hook.current.dirty).toBe(true);
  });

  it('puts the note about the rules, the new score and the changes in one warning', async () => {
    const hook = await readySession();
    vi.mocked(engine.openCase).mockReturnValueOnce({
      caseFile: caseOfToday(), notes: ['First change.', 'Second change.'], rulesNote: 'Other rules.', rulesDiffer: true,
    });
    await open(hook, '{}', 'old.json');
    const { status } = hook.current.session!.assessment;
    expect(hook.current.notice).toEqual({
      kind: 'warning',
      text: `Opened old.json. Other rules. Reassessed with ${status}. First change. Second change.`,
      lasting: true,
    });
    expect(hook.current.dirty).toBe(true);
  });

  it('keeps the open case when a file cannot be read', async () => {
    const hook = await readySession();
    await open(hook, engine.saveCase(caseOfToday()));
    const before = hook.current.session;
    await open(hook, 'not a case');
    expect(hook.current.notice?.kind).toBe('warning');
    expect(hook.current.session).toBe(before);
    expect(hook.current.generation).toBe(1);
  });

  it('warns about other rules without calling the case changed', async () => {
    const hook = await readySession();
    vi.mocked(engine.openCase).mockReturnValueOnce({
      caseFile: caseOfToday(), notes: [], rulesNote: null, rulesDiffer: true,
    });
    await open(hook, '{}', 'old.json');
    expect(hook.current.notice).toMatchObject({ kind: 'warning', lasting: false });
    expect(hook.current.dirty).toBe(false);
  });

  it('says so when the browser cannot read the file', async () => {
    const hook = await readySession();
    vi.mocked(fileIo.readFileText).mockRejectedValueOnce('The file is gone.');
    await open(hook, '{}');
    expect(hook.current.notice).toEqual({ kind: 'warning', text: 'The file is gone.' });
    expect(hook.current.session).toBeNull();
  });

  it('says so when a new case cannot start, and shows no case', async () => {
    const hook = await readySession();
    act(() => hook.current.startNewCase());
    vi.mocked(engine.newCase).mockImplementationOnce(() => {
      throw new Error('No rules.');
    });
    act(() => hook.current.startNewCase());
    expect(hook.current).toMatchObject({ session: null, notice: { kind: 'warning', text: 'No rules.' }, generation: 1 });
  });

  it('returns and shows why an edit was refused', async () => {
    const hook = await readySession();
    act(() => hook.current.startNewCase());
    let problem: string | null = null;
    act(() => {
      problem = hook.current.commitCase({
        ...hook.current.session!.caseFile, today: [{ code: 'ZZ9', strength: 'strong' }],
      });
    });
    expect(problem).toBeTruthy();
    expect(hook.current.notice).toEqual({ kind: 'warning', text: problem });
    expect(hook.current.dirty).toBe(false);
  });

  it('loads the criteria again and forgets the undo steps when the rules of the case change', async () => {
    const hook = await readySession();
    act(() => hook.current.startNewCase());
    act(() => void hook.current.commitCase({ ...hook.current.session!.caseFile, gene_decision: 'established' }));
    expect(hook.current.undo).toBeDefined();
    const reloaded = engine.criteria().slice(0, 2);
    vi.mocked(engine.criteria).mockReturnValueOnce(reloaded);
    act(() => {
      const { caseFile } = hook.current.session!;
      hook.current.commitCase({ ...caseFile, rule_set: { ...caseFile.rule_set } });
    });
    expect(hook.current.criteriaList).toBe(reloaded);
    expect(hook.current.undo).toBeUndefined();
  });

  it('starts with the typed variant as an unsaved edit, and an empty case as saved', async () => {
    const hook = await readySession();
    act(() => hook.current.startNewCase('NM_000540.3:c.7354C>T'));
    expect(hook.current.session?.caseFile.variant).toBe('NM_000540.3:c.7354C>T');
    expect(hook.current.dirty).toBe(true);
    act(() => hook.current.startNewCase());
    expect(hook.current.dirty).toBe(false);
  });

  it('keeps the saved text as its own undo step when typing goes on at once', async () => {
    const hook = await readySession();
    vi.mocked(fileIo.downloadJsonFile).mockReturnValue(undefined);
    act(() => hook.current.startNewCase());
    const typeGene = (gene: string) => act(() => void hook.current.commitCase({ ...hook.current.session!.caseFile, gene }));
    typeGene('R');
    typeGene('RY');
    act(() => hook.current.saveCurrentCase());
    typeGene('RYR');
    act(() => hook.current.undo?.());
    expect(hook.current.session?.caseFile.gene).toBe('RY');
    expect(hook.current.dirty).toBe(false);
  });

  it('says where it saved, and removes that message on undo', async () => {
    const hook = await readySession();
    act(() => hook.current.startNewCase());
    act(() => void hook.current.commitCase({ ...hook.current.session!.caseFile, gene_decision: 'established' }));
    vi.mocked(fileIo.downloadJsonFile).mockReturnValue(undefined);
    act(() => hook.current.saveCurrentCase());
    expect(hook.current.notice?.kind).toBe('confirm');
    expect(hook.current.notice?.text).toMatch(/^Saved to .+\.classivar\.json\.$/);
    expect(hook.current.dirty).toBe(false);
    const { generation } = hook.current;
    act(() => hook.current.undo?.());
    expect(hook.current.notice).toBeNull();
    expect(hook.current.dirty).toBe(true);
    expect(hook.current.generation).toBe(generation + 1);
    act(() => hook.current.redo?.());
    expect(hook.current.dirty).toBe(false);
  });

  it('warns and stays unsaved when saving fails', async () => {
    const hook = await readySession();
    act(() => hook.current.startNewCase('NM_000540.3:c.7354C>T'));
    vi.mocked(engine.saveCase).mockImplementationOnce(() => {
      throw new Error('Cannot write this case.');
    });
    act(() => hook.current.saveCurrentCase());
    expect(hook.current.notice).toEqual({ kind: 'warning', text: 'Cannot write this case.' });
    expect(hook.current.dirty).toBe(true);
  });

  it('closes the case and goes back to the first step', async () => {
    const hook = await readySession();
    await open(hook, engine.saveCase(caseOfToday()));
    act(() => hook.current.closeCase());
    expect(hook.current).toMatchObject({ session: null, step: 'variant', notice: null, dirty: false, generation: 2 });
    expect(hook.current.undo).toBeUndefined();
  });

  it('reports an engine that does not start, and never says it is ready', async () => {
    vi.mocked(engine.initEngine).mockRejectedValueOnce(new Error('No WebAssembly.'));
    const { result } = renderHook(() => useCaseSession());
    await waitFor(() => expect(result.current.engineError).toBe('No WebAssembly.'));
    expect(result.current.engineReady).toBe(false);
    expect(result.current.emptyStatus).toBe('UNVERIFIED rules');
  });
});

describe('the facts for the step bar', () => {
  it('are empty without a case, with every criterion still to review', async () => {
    const hook = await readySession();
    expect(hook.current.facts).toEqual({
      variant: '', variantChecked: false, conditionName: null, gene: '', geneLinkDecided: false, observations: 0,
      reports: 0, reviewed: 0, deferred: 0, totalCriteria: engine.criteria().length, counted: 0, classSummary: 'No class yet',
    });
  });

  it('come from the open case', async () => {
    const hook = await readySession();
    await open(hook, engine.saveCase({
      ...caseOfToday(),
      review: { facts: {}, decisions: { BS1: 'deferred', BP7: 'does_not_apply' } },
    }));
    const { caseFile, assessment } = hook.current.session!;
    expect(hook.current.facts).toEqual({
      variant: REAL_RYR1_CASE.variant,
      variantChecked: true,
      conditionName: 'RYR1-related myopathy',
      gene: 'RYR1',
      geneLinkDecided: true,
      observations: 0,
      reports: REAL_RYR1_CASE.records.length,
      reviewed: caseFile.today.length + 2,
      deferred: 1,
      totalCriteria: engine.criteria().filter((c) => !c.discouraged).length,
      counted: assessment.items.filter((item) => item.counted).length,
      classSummary: `${assessment.classification} · +${assessment.points}`,
    });
  });

  it('say why there is no plain class', async () => {
    const hook = await readySession();
    act(() => hook.current.restore(engine.saveCase({ ...caseOfToday(), gene_decision: 'not_established' })));
    expect(hook.current.facts.classSummary).toBe('VUS held: gene link doubtful');
    act(() => hook.current.restore(engine.saveCase({
      ...caseOfToday(), today: [{ code: 'PM2', strength: 'supporting' }, { code: 'BA1', strength: 'stand_alone' }],
    })));
    expect(hook.current.facts.classSummary).toBe('Class withheld');
  });
});
