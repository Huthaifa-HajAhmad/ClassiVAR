export const U32_MAX = 4_294_967_295;
/** Largest integer representable exactly in JSON/JS and safely fitting Rust u64. */
export const SAFE_COUNT_MAX = Number.MAX_SAFE_INTEGER;

const DECIMAL_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const WHOLE_NUMBER = /^\d+$/;

export type ParsedValue<T> = { ok: true; value: T | null } | { ok: false; error: string };

function exampleSuffix(example?: string): string {
  return example ? `, for example ${example}` : '';
}

function normalizeZero(n: number): number {
  return n === 0 ? 0 : n;
}

export function parseOptionalNumber(
  raw: string,
  label: string,
  opts?: { min?: number; max?: number; exclusiveMin?: boolean; example?: string },
): ParsedValue<number> {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const ex = exampleSuffix(opts?.example);
  if (!DECIMAL_NUMBER.test(trimmed)) {
    return { ok: false, error: `${label}: enter a finite number${ex}.` };
  }
  const n = Number(trimmed);
  if (!Number.isFinite(n)) {
    return { ok: false, error: `${label}: enter a finite number${ex}.` };
  }
  const min = opts?.min;
  const max = opts?.max;
  const exclusiveMin = opts?.exclusiveMin ?? false;
  if (min !== undefined && max !== undefined) {
    if (exclusiveMin ? n <= min || n > max : n < min || n > max) {
      const bound = exclusiveMin ? `above ${min} and at most ${max}` : `between ${min} and ${max}`;
      return { ok: false, error: `${label}: enter a number ${bound}${ex}.` };
    }
  } else if (min !== undefined && (exclusiveMin ? n <= min : n < min)) {
    const bound = exclusiveMin ? `above ${min}` : `${min} or greater`;
    return { ok: false, error: `${label}: enter a number ${bound}${ex}.` };
  } else if (max !== undefined && n > max) {
    return { ok: false, error: `${label}: enter a number of ${max} or less${ex}.` };
  }
  return { ok: true, value: normalizeZero(n) };
}

export function parseOptionalCount(
  raw: string,
  label: string,
  opts?: { min?: number; max?: number; example?: string },
): ParsedValue<number> {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const min = opts?.min ?? 0;
  const max = opts?.max ?? U32_MAX;
  const ex = exampleSuffix(opts?.example);
  const msg = `${label}: enter a whole number between ${min} and ${max.toLocaleString('en-US')}${ex}.`;
  if (!WHOLE_NUMBER.test(trimmed)) {
    return { ok: false, error: msg };
  }
  const n = Number(trimmed);
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    return { ok: false, error: msg };
  }
  return { ok: true, value: normalizeZero(n) };
}

export function firstError(results: ParsedValue<unknown>[]): string | null {
  for (const item of results) {
    if (!item.ok) return item.error;
  }
  return null;
}

export function readSafely<T>(run: () => T): { ok: true; value: T } | { ok: false; error: string } {
  try {
    return { ok: true, value: run() };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Could not evaluate helper input: ${message}` };
  }
}

export function HelperInputError({ message, id }: { message: string; id?: string }) {
  return (
    <div id={id} className="notice warning" role="alert">
      {message}
    </div>
  );
}
