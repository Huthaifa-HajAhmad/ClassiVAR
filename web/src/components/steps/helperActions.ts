import { replaceWithReading } from '../../lib/criteria';
import { choosePredictionTool } from '../../lib/predictionTool';
import type { Applied, CaseFile, Strength } from '../../lib/types';
import type { HelperActions } from './HelperLocusForms';

interface Sources {
  caseFile: CaseFile;
  rivalsMap: Record<string, string[]>;
  effectiveKept: ReadonlySet<string>;
  appliedMap: Map<string, Applied>;
  onTryChange: (next: CaseFile) => string | null;
  onApply: (applied: Applied) => string | null;
  clearKept: (code: string) => void;
  setKeptProposals: (updater: (prev: Set<string>) => Set<string>) => void;
}

/** What the evidence helpers may ask about the case, and the choices they can pass back. */
export function buildHelperActions(sources: Sources): HelperActions {
  const { caseFile, rivalsMap, effectiveKept, appliedMap, onTryChange, clearKept, setKeptProposals } = sources;
  return {
    rivalsFor: (code) => rivalsMap[code] ?? [],
    isKept: (code) => effectiveKept.has(code),
    appliedStrength: (code) => appliedMap.get(code)?.strength,
    onApply: (code: string, strength: Strength, reason: string) => {
      sources.onApply({ code, strength, reason });
    },
    onReplace: (rivals, code, strength, reason) => {
      if (!onTryChange(replaceWithReading(caseFile, rivals, { code, strength, reason }))) clearKept(code);
    },
    onKeep: (code) => setKeptProposals((prev) => new Set(prev).add(code)),
    onReconsider: clearKept,
    onChooseTool: (toolId) => {
      onTryChange(choosePredictionTool(caseFile, toolId));
    },
  };
}
