import { expect, it } from 'vitest';
import { classKeyFromLabel } from './format';

it.each([
  ['P', 'pathogenic'], [' PATHOGENIC ', 'pathogenic'],
  ['lp', 'likely_pathogenic'], ['likely_pathogenic', 'likely_pathogenic'], ['Likely Pathogenic', 'likely_pathogenic'],
  ['LB', 'likely_benign'], ['likely_benign', 'likely_benign'], ['Likely benign', 'likely_benign'],
  ['b', 'benign'], ['Benign', 'benign'],
  ['VUS-low', 'vus'], ['Uncertain', 'vus'],
  ['', null], ['risk factor', null], ['constructor', null],
])('reads the class label "%s" as %s', (label, key) => {
  expect(classKeyFromLabel(label)).toBe(key);
});
