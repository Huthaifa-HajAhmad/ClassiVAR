import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { initEngine, newCase, saveCase } from '../engine';
import { engineBytes } from '../test-fixtures/engineBytes';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { useCaseSession } from './useCaseSession';

it('keeps what it said about the rules of an opened case after an edit', async () => {
  await initEngine(await engineBytes());
  const { result } = renderHook(() => useCaseSession());
  await waitFor(() => expect(result.current.engineReady).toBe(true));
  // The published case names its rules without a fingerprint, so nothing proves they are the same.
  const named = newCase().rule_set;
  delete named.sha256;
  const text = saveCase({ ...REAL_RYR1_CASE, rule_set: named });
  await act(() => result.current.openCaseFile(new File([text], 'ryr1.classivar.json')));
  expect(result.current.notice?.text).toMatch(/Rule fingerprint unknown/);

  act(() => {
    result.current.commitCase({ ...result.current.session!.caseFile, gene_decision: 'not_decided' });
  });
  expect(result.current.notice?.text).toMatch(/Rule fingerprint unknown/);
});
