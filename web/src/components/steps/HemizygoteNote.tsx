import type { HemizygoteCounts } from '../../generated/lookup';

/** People who carry the variant on their only X or Y chromosome. For information: no criterion follows from it here. */
export function HemizygoteNote({ counts: { total, groups } }: { counts: HemizygoteCounts }) {
  const number = (value: number) => value.toLocaleString('en-US');
  const byGroup = groups.map(({ id, count }) => `${id} ${number(count)}`).join(', ');
  return (
    <p id="helper-pop-hemizygotes" className="t-caption">
      <strong>Hemizygotes: {total === null ? 'not given by gnomAD' : number(total)}.</strong> These are people with one
      copy of this chromosome, usually males, who carry the variant on it.
      {total === null ? ' A missing count does not mean 0.' : null}
      {total || groups.length > 0 ? ` By gnomAD group: ${byGroup || 'not given'}.` : null}
    </p>
  );
}
