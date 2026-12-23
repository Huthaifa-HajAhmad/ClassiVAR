import initWasm, {
  assess_case_json,
  criteria_json,
  load_case_json,
  new_case_json,
  open_case_json,
  save_case_json,
} from './pkg/classivar_wasm.js';

export type GeneDecision = 'not_decided' | 'established' | 'not_established';
export type ReviewDecision = 'does_not_apply' | 'deferred';
export type Origin = 'unknown' | 'documented' | 'reconstructed';

export type Inheritance =
  | 'autosomal_dominant'
  | 'autosomal_recessive'
  | 'x_linked'
  | 'semidominant'
  | 'mitochondrial'
  | 'unknown';

export type ClassKey =
  | 'benign'
  | 'likely_benign'
  | 'vus'
  | 'likely_pathogenic'
  | 'pathogenic';

export interface RuleSetRef {
  id: string;
  version: string;
}

export interface Applied {
  code: string;
  strength: string;
  situation?: string | null;
  gene_level?: string | null;
  reason?: string | null;
}

export interface Condition {
  name: string;
  mondo?: string | null;
  inheritance: Inheritance;
}

export interface VariantIdentity {
  allele_id: string | null;
  grch38: string | null;
  grch37: string | null;
  mane_select: string | null;
  coding: string[];
  protein: string | null;
  gene: string | null;
  clinvar_variation: number | null;
  dbsnp: number | null;
  checked_with: string;
  checked_on: string;
}

export interface RecordSource {
  accession: string;
  review_status: string;
  last_evaluated: string | null;
  stated_criteria: string | null;
  narrative: string;
  pubmed_ids: string[];
  imported_on: string;
}

export interface SavedRecord {
  label: string;
  year: number | string | null;
  class: ClassKey | null;
  reported_tier?: string | null;
  condition?: Condition | null;
  source?: RecordSource | null;
  criteria: Applied[];
}

export interface Observation {
  source: string;
  finding: string;
  reason: string;
  origin: Origin;
  verified: boolean;
  codes: string[];
  report: number | null;
}

export interface CaseReview {
  decisions: Record<string, ReviewDecision>;
  observations?: Observation[];
  facts: Record<string, string>;
}

export interface CaseFile {
  format: number;
  app_version: string;
  saved_on: string;
  rule_set: RuleSetRef;
  variant: string;
  gene: string;
  gene_decision: GeneDecision;
  today: Applied[];
  records: SavedRecord[];
  comparison_record?: number;
  identity: VariantIdentity | null;
  condition: Condition | null;
  review?: CaseReview;
}

export interface CriterionGuide {
  id: string;
  label: string;
  strength: string;
}

export interface CriterionGeneLevel {
  id: string;
  label: string;
}

export interface ClassMinPoints {
  pathogenic: number;
  likelyPathogenic: number;
  vus: number;
  likelyBenign: number;
}

export interface Criterion {
  code: string;
  title: string;
  description: string;
  strengths: string[];
  defaultStrength: string;
  discouraged?: boolean;
  guides: CriterionGuide[];
  geneLevels: CriterionGeneLevel[];
}

export interface AssessmentItem {
  code: string;
  points: number;
  counted: boolean;
}

export interface Assessment {
  status: string;
  points: number;
  classification: string | null;
  reasons: string[];
  items: AssessmentItem[];
  warnings: string[];
  classMinPoints?: ClassMinPoints;
}

export interface OpenedCase {
  caseFile: CaseFile;
  notes: string[];
}

let initialized = false;
let initPromise: Promise<void> | null = null;

function toError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }
  return new Error(typeof error === 'string' ? error : String(error));
}

function requireInit(): void {
  if (!initialized) {
    throw new Error('ClassiVAR engine is not initialized. Call initEngine() first.');
  }
}

export async function initEngine(): Promise<void> {
  if (initialized) {
    return;
  }
  if (!initPromise) {
    initPromise = (async () => {
      if (import.meta.url.startsWith('file:')) {
        const fsModule: string = 'node:' + 'fs/promises';
        const { readFile } = (await import(/* @vite-ignore */ fsModule)) as {
          readFile: (path: URL) => Promise<Uint8Array>;
        };
        const wasmFile = 'classivar_wasm_bg.wasm';
        const wasmUrl = new URL(`./pkg/${wasmFile}`, import.meta.url);
        const bytes = await readFile(wasmUrl);
        await initWasm({ module_or_path: bytes });
      } else {
        await initWasm();
      }
      initialized = true;
    })().catch((error: unknown) => {
      initPromise = null;
      throw toError(error);
    });
  }
  await initPromise;
}

export function newCase(): CaseFile {
  requireInit();
  try {
    const savedOn = new Date().toISOString().slice(0, 10);
    return JSON.parse(new_case_json(savedOn)) as CaseFile;
  } catch (error: unknown) {
    throw toError(error);
  }
}

export function loadCase(text: string): CaseFile {
  requireInit();
  if (typeof text !== 'string') {
    throw new Error('Case input must be a JSON string.');
  }
  try {
    return JSON.parse(load_case_json(text)) as CaseFile;
  } catch (error: unknown) {
    throw toError(error);
  }
}

export function openCase(text: string): OpenedCase {
  requireInit();
  if (typeof text !== 'string') {
    throw new Error('Case input must be a JSON string.');
  }
  try {
    return JSON.parse(open_case_json(text)) as OpenedCase;
  } catch (error: unknown) {
    throw toError(error);
  }
}

export function saveCase(file: CaseFile): string {
  requireInit();
  if (!file || typeof file !== 'object') {
    throw new Error('Case file must be an object.');
  }
  try {
    return save_case_json(JSON.stringify(file));
  } catch (error: unknown) {
    throw toError(error);
  }
}

export function criteria(): Criterion[] {
  requireInit();
  try {
    return JSON.parse(criteria_json()) as Criterion[];
  } catch (error: unknown) {
    throw toError(error);
  }
}

export function assess(file: CaseFile): Assessment {
  requireInit();
  if (!file || typeof file !== 'object') {
    throw new Error('Case file must be an object.');
  }
  try {
    return JSON.parse(assess_case_json(JSON.stringify(file))) as Assessment;
  } catch (error: unknown) {
    throw toError(error);
  }
}

export {
  checkGuideStrength,
  readDeNovo,
  readFunctionalControls,
  readLocus,
  readNonSegregation,
  readOddspath,
  readPm3,
  readPopulation,
  readPredictor,
  resetCustomRules,
  resetCustomRulesForCase,
  reviewPlan,
  rulesBundle,
  setCustomRules,
  setCustomRulesForCase,
  tryReviewPlan,
  tryRulesBundle,
  validateCustomRules,
} from './reviewEngine.ts';
export type * from './reviewTypes.ts';
