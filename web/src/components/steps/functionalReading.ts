import { readFunctionalControls, readOddspath, type EvidenceReading } from '../../reviewEngine';
import { firstError, parseOptionalCount, parseOptionalNumber, readSafely } from './HelperValidation';

export interface FunctionalFields {
  damaging: boolean;
  experimentalControls: boolean;
  pathogenic: string;
  benign: string;
}

export interface FunctionalOutcome {
  reading: EvidenceReading | null;
  error: string | null;
}

const NOTHING: FunctionalOutcome = { reading: null, error: null };

function fromEngine(run: () => EvidenceReading | null): FunctionalOutcome {
  const safe = readSafely(run);
  return safe.ok ? { reading: safe.value, error: null } : { reading: null, error: safe.error };
}

export function readControls(fields: FunctionalFields): FunctionalOutcome {
  const pathogenic = parseOptionalCount(fields.pathogenic, 'Pathogenic validation controls', { example: '6' });
  const benign = parseOptionalCount(fields.benign, 'Benign validation controls', { example: '5' });
  const error = firstError([pathogenic, benign]);
  if (error) return { reading: null, error };
  const p = pathogenic.ok ? (pathogenic.value ?? 0) : 0;
  const b = benign.ok ? (benign.value ?? 0) : 0;
  if (p === 0 && b === 0) return NOTHING;
  return fromEngine(() => readFunctionalControls(fields.damaging, fields.experimentalControls, p, b));
}

export function readOddspathText(text: string): FunctionalOutcome {
  const parsed = parseOptionalNumber(text, 'OddsPath', { min: 0, example: '5.2' });
  if (!parsed.ok) return { reading: null, error: parsed.error };
  const value = parsed.value;
  return value === null ? NOTHING : fromEngine(() => readOddspath(value));
}
