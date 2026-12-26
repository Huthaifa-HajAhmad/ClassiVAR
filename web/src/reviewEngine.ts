import {
  check_guide_strength_json,
  combining_table_json,
  compare_reports_json,
  read_de_novo_json,
  read_functional_controls_json,
  read_locus_json,
  read_non_segregation_json,
  read_oddspath_json,
  read_pm3_json,
  read_population_groups_json,
  read_population_json,
  read_predictor_json,
  report_history_json,
  reset_custom_rules_for_case_json,
  reset_custom_rules_json,
  review_plan_json,
  rules_bundle_json,
  set_custom_rules_for_case_json,
  set_custom_rules_json,
  validate_custom_rules_json,
} from './pkg/classivar_wasm.js';
import type { CaseFile } from './engine';
import type { CombiningTable, ContinentalReading, ReportComparison } from './generated/engine';
import type { GroupCount } from './generated/lookup';
import type {
  DeNovoInput,
  DeNovoReading,
  EvidenceReading,
  GuideStrengthResult,
  LocusInput,
  LocusReading,
  NonSegregationReading,
  Pm3Reading,
  PopulationInput,
  PopulationResult,
  ReviewPlan,
  RulesBundle,
} from './reviewTypes';

export type * from './reviewTypes';

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(typeof error === 'string' ? error : String(error));
}

function parseJson<T>(run: () => string): T {
  try {
    return JSON.parse(run()) as T;
  } catch (error) {
    throw toError(error);
  }
}

export function rulesBundle(): RulesBundle {
  return parseJson<RulesBundle>(() => rules_bundle_json());
}

export function reviewPlan(file: CaseFile, openStep?: number | null): ReviewPlan {
  return parseJson<ReviewPlan>(() => review_plan_json(JSON.stringify(file), openStep ?? undefined));
}

export function checkGuideStrength(
  code: string,
  situation: string,
  geneLevel?: string | null,
): GuideStrengthResult {
  return parseJson<GuideStrengthResult>(() =>
    check_guide_strength_json(code, situation, geneLevel ?? undefined),
  );
}

/** The same check, or null when the engine cannot answer. */
export function tryCheckGuideStrength(
  code: string,
  situation: string,
  geneLevel?: string | null,
): GuideStrengthResult | null {
  try {
    return checkGuideStrength(code, situation, geneLevel);
  } catch {
    return null;
  }
}

export function readPopulation(
  input: PopulationInput,
  onBa1ExceptionList: boolean,
): PopulationResult {
  return parseJson<PopulationResult>(() =>
    read_population_json(JSON.stringify(input), onBa1ExceptionList),
  );
}

export function readPopulationGroups(groups: readonly GroupCount[]): ContinentalReading | null {
  return parseJson<ContinentalReading | null>(() => read_population_groups_json(JSON.stringify(groups)));
}

export function readPredictor(predictorId: string, score: number): EvidenceReading | null {
  return parseJson<EvidenceReading | null>(() => read_predictor_json(predictorId, score));
}

export function readFunctionalControls(
  damaging: boolean,
  experimentalControls: boolean,
  pathogenicControls: number,
  benignControls: number,
): EvidenceReading | null {
  return parseJson<EvidenceReading | null>(() =>
    read_functional_controls_json(
      damaging,
      experimentalControls,
      pathogenicControls,
      benignControls,
    ),
  );
}

export function readOddspath(value: number): EvidenceReading | null {
  return parseJson<EvidenceReading | null>(() => read_oddspath_json(value));
}

export function readLocus(input: LocusInput): LocusReading {
  return parseJson<LocusReading>(() => read_locus_json(JSON.stringify(input)));
}

export function readNonSegregation(situationId: string): NonSegregationReading {
  return parseJson<NonSegregationReading>(() => read_non_segregation_json(situationId));
}

export function readDeNovo(input: DeNovoInput): DeNovoReading {
  return parseJson<DeNovoReading>(() => read_de_novo_json(JSON.stringify(input)));
}

export function readPm3(counts: number[]): Pm3Reading {
  return parseJson<Pm3Reading>(() => read_pm3_json(JSON.stringify(counts)));
}

export function validateCustomRules(
  rulesToml: string,
  signoffsToml?: string | null,
): RulesBundle {
  return parseJson<RulesBundle>(() =>
    validate_custom_rules_json(rulesToml, signoffsToml ?? undefined),
  );
}

export function setCustomRules(
  rulesToml: string,
  signoffsToml?: string | null,
): RulesBundle {
  return parseJson<RulesBundle>(() =>
    set_custom_rules_json(rulesToml, signoffsToml ?? undefined),
  );
}

export function setCustomRulesForCase(
  rulesToml: string,
  signoffsToml: string | null | undefined,
  file: CaseFile,
): RulesBundle {
  return parseJson<RulesBundle>(() =>
    set_custom_rules_for_case_json(rulesToml, signoffsToml ?? undefined, JSON.stringify(file)),
  );
}

export function resetCustomRules(): RulesBundle {
  return parseJson<RulesBundle>(() => reset_custom_rules_json());
}

export function resetCustomRulesForCase(file: CaseFile): RulesBundle {
  return parseJson<RulesBundle>(() => reset_custom_rules_for_case_json(JSON.stringify(file)));
}

export function tryRulesBundle(): RulesBundle | null {
  try {
    return rulesBundle();
  } catch {
    return null;
  }
}

export function tryReviewPlan(file: CaseFile, openStep?: number | null): ReviewPlan | null {
  try {
    return reviewPlan(file, openStep);
  } catch {
    return null;
  }
}

export type ReportHistoryScore = null | { error: string } | {
  classification: string | null;
  points: number;
  reasons: string[];
};

export function tryReportHistory(
  file: CaseFile,
): { ok: true; scores: ReportHistoryScore[] } | { ok: false; error: string } {
  try {
    return {
      ok: true,
      scores: JSON.parse(report_history_json(JSON.stringify(file))) as ReportHistoryScore[],
    };
  } catch (error) {
    return { ok: false, error: toError(error).message };
  }
}

type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };

function attempt<T>(run: () => string): Outcome<T> {
  try {
    return { ok: true, value: JSON.parse(run()) as T };
  } catch (error) {
    return { ok: false, error: toError(error).message };
  }
}

/** Today's class against the chosen earlier report, or the latest one. */
export function tryCompareReports(file: CaseFile): Outcome<ReportComparison> {
  return attempt(() => compare_reports_json(JSON.stringify(file)));
}

/** The 2015 combining table; `null` where it explains nothing, such as without evidence. */
export function tryCombiningTable(file: CaseFile): Outcome<CombiningTable | null> {
  return attempt(() => combining_table_json(JSON.stringify(file)));
}
