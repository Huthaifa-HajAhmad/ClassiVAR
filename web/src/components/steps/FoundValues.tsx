import type { ContinentalReading, GroupFrequency } from '../../generated/engine';
import type { CachedFinding } from '../../lib/prefetch';
import { foundScores, type FoundPopulation } from '../../lib/worksheetValues';
import { HemizygoteNote } from './HemizygoteNote';

/** A retrieved value the curator may copy into the worksheet. Copying applies no criterion. */
export interface PopulationValues {
  frequency: string;
  alleles: string;
  faf95: string;
  origin: string;
}

function groupText({ label, observed, tested, frequency }: GroupFrequency): string {
  const share = frequency === 0 ? '0' : frequency.toExponential(3);
  return `${label}: ${observed.toLocaleString('en-US')} of ${tested.toLocaleString('en-US')} alleles (${share})`;
}

function PopulationCautions({ reading, seen, warnings }: { reading: ContinentalReading; seen: boolean; warnings: string[] }) {
  const { highest, enough_for_ba1: enough, too_small: tooSmall, observed_elsewhere: elsewhere } = reading;
  const cautions = [
    enough ? '' : 'No continental group has enough alleles for BA1.',
    tooSmall ? `Higher, but in too few alleles for BA1: ${groupText(tooSmall)}.` : '',
    elsewhere > 0
      ? `Also seen ${elsewhere === 1 ? 'once' : `${elsewhere.toLocaleString('en-US')} times`} in groups that do not count here, such as founder populations.`
      : '',
    seen && highest.observed === 0 ? 'The variant is not absent.' : '',
    warnings.length > 0 ? `gnomAD marks this record with a quality warning: ${warnings.join(', ')}.` : '',
  ];
  return cautions.filter(Boolean).map((text) => (
    <span key={text} className="t-caption">
      {text}
    </span>
  ));
}

/** Why there is nothing to copy, or null when no population lookup has answered. */
function nothingToCopy(found: FoundPopulation | null, findings: readonly CachedFinding[]): string | null {
  if (found) {
    const notAbsent = found.seen ? ' The variant is not absent: gnomAD saw it elsewhere.' : '';
    return `gnomAD tested no alleles in a continental group at this site.${notAbsent}`;
  }
  const kinds = findings.map(({ measure }) => measure.kind);
  if (kinds.includes('absent')) {
    return 'gnomAD has no record of this variant. That does not prove that the site was tested. Check the coverage before you tick "Absent".';
  }
  // gnomAD has two data sets. One without coverage says nothing about the other.
  if (kinds.includes('frequency')) {
    return 'gnomAD gave no count for each group, so there is nothing to copy. The overall frequency is not the one BA1 needs.';
  }
  return kinds.includes('no_coverage')
    ? 'gnomAD tested no alleles at this site, so there is nothing to copy. That is not the same as absent.'
    : null;
}

/** The source for the saved reason. The group of the filtering frequency can differ from the highest one. */
function copiedFrom({ origin, filteringFrequency, filteringGroup, warnings }: FoundPopulation, highest: string): string {
  const filtered = filteringFrequency === null ? '' : `, FAF95 from group ${filteringGroup ?? 'not named'}`;
  const warned = warnings.length > 0 ? `, quality warning ${warnings.join(', ')}` : '';
  return `${origin}, highest group ${highest}${filtered}${warned}`;
}

interface FoundPopulationProps {
  found: FoundPopulation | null;
  findings: readonly CachedFinding[];
  onUse: (values: PopulationValues) => void;
}

export function FoundPopulationValues(props: FoundPopulationProps) {
  return (
    <>
      <CopyablePopulation {...props} />
      {props.found?.hemizygotes ? <HemizygoteNote counts={props.found.hemizygotes} /> : null}
    </>
  );
}

function CopyablePopulation({ found, findings, onUse }: FoundPopulationProps) {
  if (!found?.reading) {
    const text = nothingToCopy(found, findings);
    return text ? <p className="t-caption">{text}</p> : null;
  }
  const { reading, seen, filteringFrequency: faf95, filteringGroup, warnings, origin } = found;
  const { highest } = reading;
  return (
    <div className="notice" role="note" aria-label="Values found in gnomAD">
      <span className="t-caption">
        {origin}. Highest continental group: {groupText(highest)}.{' '}
        {faf95 === null
          ? 'gnomAD gives no filtering frequency (FAF95).'
          : `Filtering frequency (FAF95): ${faf95.toExponential(3)}, from gnomAD's group ${filteringGroup ?? 'not named'}.`}
      </span>
      <PopulationCautions reading={reading} seen={seen} warnings={warnings} />
      <div className="row">
        <button
          id="btn-helper-pop-use-found"
          type="button"
          className="btn secondary sm"
          onClick={() =>
            onUse({
              frequency: String(highest.frequency),
              alleles: String(highest.tested),
              faf95: faf95 === null ? '' : String(faf95),
              origin: copiedFrom(found, highest.label),
            })
          }
        >
          Copy these values into the boxes
        </button>
      </div>
    </div>
  );
}

export function FoundScoreValues({
  findings,
  toolId,
  onUse,
}: {
  findings: readonly CachedFinding[];
  toolId: string;
  onUse: (score: string, origin: string) => void;
}) {
  const scores = foundScores(findings, toolId);
  if (scores.length === 0) return null;
  const buttons = scores.map(({ origin, value }, idx) => (
    <button
      key={`${origin}-${idx}`}
      id={`btn-helper-predictor-use-found-${idx}`}
      type="button"
      className="btn secondary sm"
      onClick={() => onUse(String(value), origin)}
    >
      Copy the found score {value} ({origin})
    </button>
  ));
  return <div className="row">{buttons}</div>;
}
