import initWasm, {
  assess_case_json,
  criteria_json,
  load_case_json,
  new_case_json,
  open_case_json,
  save_case_json,
} from './pkg/classivar_wasm.js';
import type { Assessment, CaseFile, Criterion, OpenedCase } from './generated/engine';

export type * from './generated/engine';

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

/** Start the engine once. Node programs and tests pass the compiled bytes; a browser fetches them. */
export async function initEngine(wasmBytes?: BufferSource): Promise<void> {
  if (initialized) {
    return;
  }
  initPromise ??= initWasm(wasmBytes && { module_or_path: wasmBytes })
    .then(() => {
      initialized = true;
    })
    .catch((error: unknown) => {
      initPromise = null;
      throw toError(error);
    });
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
