import { expect, it } from 'vitest';
import { parseOptionalCount, parseOptionalNumber } from './HelperValidation';

it.each([
  ['x', {}, 'Score: enter a finite number.'],
  ['1e999', { example: '0.5' }, 'Score: enter a finite number, for example 0.5.'],
  ['2', { min: 0, max: 1, example: '0.5' }, 'Score: enter a number between 0 and 1, for example 0.5.'],
  ['0', { min: 0, max: 1, exclusiveMin: true }, 'Score: enter a number above 0 and at most 1.'],
  ['2', { min: 0, max: 1, exclusiveMin: true }, 'Score: enter a number above 0 and at most 1.'],
  ['-1', { min: 0 }, 'Score: enter a number 0 or greater.'],
  ['0', { min: 0, exclusiveMin: true }, 'Score: enter a number above 0.'],
  ['2', { max: 1 }, 'Score: enter a number of 1 or less.'],
])('explains why the number "%s" is refused', (raw, options, error) => {
  expect(parseOptionalNumber(raw, 'Score', options)).toEqual({ ok: false, error });
});

it.each([['0', { min: 0, max: 1 }], ['1', { max: 1 }], ['1', { min: 0, max: 1, exclusiveMin: true }], ['-5', {}]])(
  'accepts the number "%s" at or inside the limits', (raw, options) => {
    expect(parseOptionalNumber(raw, 'Score', options)).toEqual({ ok: true, value: Number(raw) });
  },
);

it('explains which whole numbers are allowed', () => {
  expect(parseOptionalCount('x', 'Count')).toEqual({
    ok: false, error: 'Count: enter a whole number between 0 and 4,294,967,295.',
  });
  expect(parseOptionalCount('9', 'Count', { min: 1, max: 8, example: '2' })).toEqual({
    ok: false, error: 'Count: enter a whole number between 1 and 8, for example 2.',
  });
});
