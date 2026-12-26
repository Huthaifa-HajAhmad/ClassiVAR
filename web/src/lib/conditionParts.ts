import type { Condition } from './types';

/** The parts of a condition as an empty form shows them, so two conditions can be compared part by part. */
export function conditionParts(condition: Condition | null | undefined) {
  return {
    name: condition?.name ?? '',
    mondo: condition?.mondo ?? '',
    inheritance: condition?.inheritance ?? 'unknown',
  };
}
