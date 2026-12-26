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

interface NumberLimits {
  min?: number;
  max?: number;
  exclusiveMin?: boolean;
}

function isWithin(n: number, { min = -Infinity, max = Infinity, exclusiveMin = false }: NumberLimits): boolean {
  return (exclusiveMin ? n > min : n >= min) && n <= max;
}

/** The limits in words, to follow "enter a number". */
function describeLimits({ min, max, exclusiveMin }: NumberLimits): string {
  if (min === undefined) return `of ${max} or less`;
  if (max === undefined) return exclusiveMin ? `above ${min}` : `${min} or greater`;
  return exclusiveMin ? `above ${min} and at most ${max}` : `between ${min} and ${max}`;
}

export function parseOptionalNumber(
  raw: string,
  label: string,
  opts: NumberLimits & { example?: string } = {},
): ParsedValue<number> {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const ex = exampleSuffix(opts.example);
  const n = Number(trimmed);
  if (!DECIMAL_NUMBER.test(trimmed) || !Number.isFinite(n)) {
    return { ok: false, error: `${label}: enter a finite number${ex}.` };
  }
  if (!isWithin(n, opts)) {
    return { ok: false, error: `${label}: enter a number ${describeLimits(opts)}${ex}.` };
  }
  return { ok: true, value: normalizeZero(n) };
}

export function parseOptionalCount(
  raw: string,
  label: string,
  { min = 0, max = U32_MAX, example }: { min?: number; max?: number; example?: string } = {},
): ParsedValue<number> {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const ex = exampleSuffix(example);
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

/** An empty box counts as none. */
export function countOf(parsed: ParsedValue<number>): number {
  return parsed.ok ? (parsed.value ?? 0) : 0;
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
