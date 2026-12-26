import type { Tool } from '../generated/lookup';
import type { LookupItem } from './types';

const TOOL_NAMES: Partial<Record<Tool, string>> = { revel: 'REVEL', spliceai: 'SpliceAI', pangolin: 'Pangolin' };

export interface RepeatedScores {
  /** Positions in `items` that the earlier source already showed with the same value. */
  hidden: number[];
  caption: string | null;
}

function names(tools: Tool[]): string {
  return tools.map((tool) => TOOL_NAMES[tool] ?? tool).join(' and ');
}

function valuesByTool(items: LookupItem[]): Map<Tool, Set<number>> {
  const byTool = new Map<Tool, Set<number>>();
  for (const { measure } of items) {
    if (measure?.kind !== 'score') continue;
    byTool.set(measure.tool, (byTool.get(measure.tool) ?? new Set()).add(measure.value));
  }
  return byTool;
}

function sameSentence(same: Tool[]): string | null {
  if (same.length === 0) return null;
  return `${names(same)}: same ${same.length > 1 ? 'values' : 'value'} as gnomAD above.`;
}

function differSentence(differ: Tool[]): string | null {
  if (differ.length === 0) return null;
  const values = differ.length > 1 ? 'values differ' : 'value differs';
  return `${names(differ)}: the ${values} from gnomAD above, so both are shown.`;
}

/**
 * Says which scores need not be shown a second time. A tool is left out only when every value
 * the later source gave for it is also among the earlier source's values.
 */
export function splitRepeatedScores(items: LookupItem[], earlier: LookupItem[] | null): RepeatedScores {
  const known = valuesByTool(earlier ?? []);
  const repeated = [...valuesByTool(items)].filter(([tool]) => known.has(tool));
  const isSame = ([tool, values]: [Tool, Set<number>]) => [...values].every((v) => known.get(tool)?.has(v));
  const same = repeated.filter(isSame).map(([tool]) => tool);
  const differ = repeated.filter((entry) => !isSame(entry)).map(([tool]) => tool);
  const hidden = items.flatMap(({ measure }, index) =>
    measure?.kind === 'score' && same.includes(measure.tool) ? [index] : [],
  );
  const caption = [sameSentence(same), differSentence(differ)].filter(Boolean).join(' ');
  return { hidden, caption: caption || null };
}
