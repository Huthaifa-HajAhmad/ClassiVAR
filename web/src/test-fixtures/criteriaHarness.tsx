import { useState } from 'react';
import { vi } from 'vitest';
import { CriteriaStep } from '../components/steps/CriteriaStep';
import type { Assessment, CaseFile, Criterion } from '../lib/types';
import { assess_case_json, criteria_json, new_case_json } from '../pkg/classivar_wasm.js';

/** The Criteria step on the real engine. The test must initialise the engine first. */
export function wasmNewCase(): CaseFile {
  return JSON.parse(new_case_json('2026-12-21')) as CaseFile;
}

function wasmCriteria(): Criterion[] {
  return JSON.parse(criteria_json()) as Criterion[];
}

function wasmAssess(file: CaseFile): Assessment {
  return JSON.parse(assess_case_json(JSON.stringify(file))) as Assessment;
}

export function CriteriaHarness({
  initial,
  onCaseChange,
  refusal,
}: {
  initial: CaseFile;
  onCaseChange?: (next: CaseFile) => void;
  /** Every change is refused with this text, as the engine can do. */
  refusal?: string;
}) {
  const [caseFile, setCaseFile] = useState(initial);
  const assessment = wasmAssess(caseFile);
  return (
    <CriteriaStep
      caseFile={caseFile}
      criteriaList={wasmCriteria()}
      assessment={assessment}
      onTryChange={(next) => {
        if (refusal) return refusal;
        try {
          wasmAssess(next);
          setCaseFile(next);
          onCaseChange?.(next);
          return null;
        } catch (err) {
          return err instanceof Error ? err.message : String(err);
        }
      }}
      onGoTo={vi.fn()}
    />
  );
}
