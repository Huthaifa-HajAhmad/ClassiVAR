import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { assess, initEngine, openCase, type Assessment, type CaseFile } from '../engine';
import {
  applyCriterionToCase,
  MAX_REASON_CHARS,
  removeCriterionFromCase,
  setReviewDecision,
} from '../lib/criteria';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { useCaseSession } from './useCaseSession';

let capturedDownload: { filename: string; contents: string } | null = null;

vi.mock('../lib/fileIo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/fileIo')>();
  return {
    ...actual,
    downloadJsonFile: (filename: string, contents: string) => {
      capturedDownload = { filename, contents };
    },
  };
});

type Action = 'add' | 'remove' | 'setAside' | 'clearDecision' | 'rejected' | 'undo' | 'redo' | 'save' | 'restore';

// Criteria from the published RYR1 VCEP records in REAL_RYR1_CASE.
const RYR1_CRITERIA: readonly { code: string; strengths: readonly string[] }[] = [
  { code: 'PP3', strengths: ['supporting'] },
  { code: 'PS3', strengths: ['supporting', 'moderate', 'strong'] },
  { code: 'PM2', strengths: ['supporting'] },
  { code: 'PS4', strengths: ['supporting', 'moderate', 'strong'] },
  { code: 'PP1', strengths: ['supporting', 'moderate', 'strong'] },
  { code: 'PM1', strengths: ['moderate'] },
];

const SEQUENCE_COUNT = 40;
const STEPS_PER_SEQUENCE = 25;
const BASE_SEED = 0x20261223;

interface Model {
  caseFile: CaseFile;
  past: CaseFile[];
  future: CaseFile[];
  saved: CaseFile | null;
  savedJson: string | null;
  dirty: boolean;
}

type HookResult = { current: ReturnType<typeof useCaseSession> };

function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]!;
}

function sameAssessment(actual: Assessment, expected: Assessment): boolean {
  return (
    actual.status === expected.status &&
    actual.points === expected.points &&
    actual.classification === expected.classification &&
    JSON.stringify(actual.items) === JSON.stringify(expected.items) &&
    JSON.stringify(actual.warnings) === JSON.stringify(expected.warnings) &&
    JSON.stringify(actual.reasons) === JSON.stringify(expected.reasons)
  );
}

function ctxOf(seed: number, step: number, action: string): string {
  return `seed=${seed} step=${step} action=${action}`;
}

function makeRejectedEdit(base: CaseFile, rng: () => number): CaseFile {
  const kind = Math.floor(rng() * 3);
  if (kind === 0) return applyCriterionToCase(base, { code: 'PVS1', strength: 'very_strong' });
  if (kind === 1) return applyCriterionToCase(base, { code: 'ZZ9', strength: 'strong' });
  return applyCriterionToCase(base, {
    code: 'PP3',
    strength: 'supporting',
    reason: 'x'.repeat(MAX_REASON_CHARS + 1),
  });
}

function chooseAction(rng: () => number, model: Model): Action {
  const pool: Action[] = ['add', 'add', 'add', 'remove', 'setAside', 'clearDecision', 'rejected', 'save'];
  if (model.past.length > 0) pool.push('undo', 'undo');
  if (model.future.length > 0) pool.push('redo');
  if (model.savedJson !== null) pool.push('restore');
  return pick(rng, pool);
}

function assertInvariants(hook: ReturnType<typeof useCaseSession>, model: Model, ctx: string): void {
  expect(hook.session, `${ctx}: session missing`).not.toBeNull();
  const actualCase = hook.session!.caseFile;
  const actualAssess = hook.session!.assessment;
  const expectedAssess = assess(actualCase);

  expect(actualAssess.status.startsWith('UNVERIFIED rules v'), `${ctx}: status=${actualAssess.status}`).toBe(true);
  expect(sameAssessment(actualAssess, expectedAssess), `${ctx}: assessment mismatch`).toBe(true);
  expect(actualCase, `${ctx}: caseFile mismatch`).toEqual(model.caseFile);
  expect(hook.dirty, `${ctx}: dirty mismatch`).toBe(model.dirty);
  expect(Boolean(hook.undo), `${ctx}: undo availability mismatch`).toBe(model.past.length > 0);
  expect(Boolean(hook.redo), `${ctx}: redo availability mismatch`).toBe(model.future.length > 0);
}

function assertUndoRedoRoundTrip(result: HookResult, seed: number, step: number): void {
  if (!result.current.undo) return;
  const ctx = ctxOf(seed, step, 'undo-redo');
  const beforeCase = result.current.session!.caseFile;
  const beforeAssess = result.current.session!.assessment;
  const beforeDirty = result.current.dirty;

  act(() => result.current.undo?.());
  expect(result.current.redo, `${ctx}: redo missing after undo`).toBeDefined();
  act(() => result.current.redo?.());

  expect(result.current.session!.caseFile, `${ctx}: case changed`).toEqual(beforeCase);
  expect(sameAssessment(result.current.session!.assessment, beforeAssess), `${ctx}: assessment changed`).toBe(true);
  expect(result.current.dirty, `${ctx}: dirty changed`).toBe(beforeDirty);
}

function commitEdit(result: HookResult, model: Model, next: CaseFile, reject: boolean, ctx: string): void {
  const prevCase = result.current.session!.caseFile;
  const prevAssess = result.current.session!.assessment;
  const prevDirty = result.current.dirty;
  let error: string | null = null;
  act(() => {
    error = result.current.commitCase(next);
  });
  if (reject) {
    expect(error, `${ctx}: invalid edit accepted`).not.toBeNull();
    expect(result.current.session!.caseFile, `${ctx}: rejected edit changed case`).toEqual(prevCase);
    expect(sameAssessment(result.current.session!.assessment, prevAssess), `${ctx}: rejected edit changed assess`).toBe(
      true,
    );
    expect(result.current.dirty, `${ctx}: rejected edit changed dirty`).toBe(prevDirty);
    return;
  }
  expect(error, `${ctx}: valid edit rejected: ${error}`).toBeNull();
  model.past = [...model.past.slice(-99), model.caseFile];
  model.future = [];
  model.caseFile = next;
  model.dirty = true;
}

function runSave(result: HookResult, model: Model, ctx: string): void {
  capturedDownload = null;
  act(() => result.current.saveCurrentCase());
  expect(capturedDownload, `${ctx}: download missing`).not.toBeNull();
  const savedCase = result.current.session!.caseFile;
  const savedAssess = result.current.session!.assessment;
  const reopened = openCase(capturedDownload!.contents);
  const reopenedAssess = assess(reopened.caseFile);
  expect(reopened.caseFile.today, `${ctx}: saved evidence mismatch`).toEqual(savedCase.today);
  expect(reopenedAssess.classification, `${ctx}: saved class mismatch`).toBe(savedAssess.classification);
  expect(reopenedAssess.points, `${ctx}: saved points mismatch`).toBe(savedAssess.points);
  model.saved = savedCase;
  model.savedJson = capturedDownload!.contents;
  model.caseFile = savedCase;
  model.dirty = false;
}

function runRestore(result: HookResult, model: Model, ctx: string): void {
  const text = model.savedJson!;
  const expected = openCase(text).caseFile;
  const expectedAssess = assess(expected);
  act(() => result.current.restore(text));
  expect(result.current.session!.caseFile.today, `${ctx}: restored evidence mismatch`).toEqual(expected.today);
  expect(result.current.session!.assessment.classification, `${ctx}: restored class mismatch`).toBe(
    expectedAssess.classification,
  );
  // restore() opens a local copy without a filename, so the hook marks it unsaved.
  model.caseFile = result.current.session!.caseFile;
  model.past = [];
  model.future = [];
  model.saved = null;
  model.dirty = true;
}

function runStep(result: HookResult, model: Model, rng: () => number, seed: number, step: number): Action {
  const action = chooseAction(rng, model);
  const ctx = ctxOf(seed, step, action);
  const current = result.current.session!.caseFile;

  if (action === 'add') {
    const choice = pick(rng, RYR1_CRITERIA);
    commitEdit(result, model, applyCriterionToCase(current, { code: choice.code, strength: pick(rng, choice.strengths) }), false, ctx);
  } else if (action === 'remove') {
    const target = current.today.length > 0 ? pick(rng, current.today).code : pick(rng, RYR1_CRITERIA).code;
    commitEdit(result, model, removeCriterionFromCase(current, target), false, ctx);
  } else if (action === 'setAside') {
    const decision = rng() < 0.5 ? 'does_not_apply' : 'deferred';
    commitEdit(result, model, setReviewDecision(current, pick(rng, RYR1_CRITERIA).code, decision), false, ctx);
  } else if (action === 'clearDecision') {
    commitEdit(result, model, setReviewDecision(current, pick(rng, RYR1_CRITERIA).code, null), false, ctx);
  } else if (action === 'rejected') {
    commitEdit(result, model, makeRejectedEdit(current, rng), true, ctx);
  } else if (action === 'undo') {
    const target = model.past.pop()!;
    model.future.push(model.caseFile);
    model.caseFile = target;
    model.dirty = target !== model.saved;
    act(() => result.current.undo?.());
  } else if (action === 'redo') {
    const target = model.future.pop()!;
    model.past.push(model.caseFile);
    model.caseFile = target;
    model.dirty = target !== model.saved;
    act(() => result.current.redo?.());
  } else if (action === 'save') {
    runSave(result, model, ctx);
  } else {
    runRestore(result, model, ctx);
  }
  return action;
}

async function initRealEngineInJsdom(): Promise<void> {
  // Workaround for Vitest transforming `./pkg/${wasmFile}` in engine.ts:192 to `/src/pkg/classivar_wasm_bg.wasm`,
  // which drops the project path when resolved against `file:///.../web/src/engine.ts`.
  const pathMod: string = 'node:' + 'path';
  const urlMod: string = 'node:' + 'url';
  const procMod: string = 'node:' + 'process';
  const { resolve } = (await import(/* @vite-ignore */ pathMod)) as { resolve: (...p: string[]) => string };
  const { pathToFileURL } = (await import(/* @vite-ignore */ urlMod)) as { pathToFileURL: (p: string) => URL };
  const proc = (await import(/* @vite-ignore */ procMod)) as { cwd: () => string };
  const realWasmUrl = pathToFileURL(resolve(proc.cwd(), 'src/pkg/classivar_wasm_bg.wasm'));
  const OriginalURL = globalThis.URL;
  class PatchedURL extends OriginalURL {
    constructor(input: string | URL, base?: string | URL) {
      if (String(input) === '/src/pkg/classivar_wasm_bg.wasm' && String(base).startsWith('file:')) {
        super(realWasmUrl.href);
        return;
      }
      super(input, base);
    }
  }
  globalThis.URL = PatchedURL;
  try {
    await initEngine();
  } finally {
    globalThis.URL = OriginalURL;
  }
}

describe('useCaseSession seeded sequences (real WASM engine)', () => {
  beforeAll(async () => {
    await initRealEngineInJsdom();
  });

  beforeEach(() => {
    capturedDownload = null;
  });

  it('preserves session, undo/redo, save/restore, and dirty invariants across 40x25 sequences', async () => {
    for (let i = 0; i < SEQUENCE_COUNT; i += 1) {
      const seed = (BASE_SEED + Math.imul(i, 2654435761)) >>> 0;
      const rng = makeRng(seed);
      const { result, unmount } = renderHook(() => useCaseSession());
      await waitFor(() => expect(result.current.engineReady).toBe(true));

      const model: Model = { caseFile: REAL_RYR1_CASE, past: [], future: [], saved: null, savedJson: null, dirty: false };
      if (i % 2 === 0) {
        act(() => result.current.restore(JSON.stringify(REAL_RYR1_CASE)));
        runSave(result, model, ctxOf(seed, -1, 'seed-save'));
      } else {
        act(() => result.current.startNewCase());
        model.caseFile = result.current.session!.caseFile;
        model.saved = model.caseFile;
      }

      assertInvariants(result.current, model, ctxOf(seed, -1, 'init'));
      for (let step = 0; step < STEPS_PER_SEQUENCE; step += 1) {
        const action = runStep(result, model, rng, seed, step);
        assertInvariants(result.current, model, ctxOf(seed, step, action));
        assertUndoRedoRoundTrip(result, seed, step);
      }
      unmount();
    }
  });
});
