import type { ContinentalReading, GroupFrequency } from '../../generated/engine';
import type { CachedFinding } from '../../lib/prefetch';
import { foundPopulation, foundScores } from '../../lib/worksheetValues';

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

function PopulationCautions({ reading, warnings }: { reading: ContinentalReading; warnings: string[] }) {
  const { too_small: tooSmall, observed_elsewhere: elsewhere } = reading;
  return (
    <>
      {tooSmall ? (
        <span className="t-caption">
          Higher, but in too few alleles for BA1: {groupText(tooSmall)}.
        </span>
      ) : null}
      {elsewhere > 0 ? (
        <span className="t-caption">
          Also seen {elsewhere.toLocaleString('en-US')} times in groups that do not count here, such as
          founder populations. The variant is not absent.
        </span>
      ) : null}
      {warnings.length > 0 ? (
        <span className="t-caption">gnomAD marks this record with a quality warning: {warnings.join(', ')}.</span>
      ) : null}
    </>
  );
}

export function FoundPopulationValues({
  findings,
  onUse,
}: {
  findings: readonly CachedFinding[];
  onUse: (values: PopulationValues) => void;
}) {
  const found = foundPopulation(findings);
  if (!found) {
    return findings.some(({ measure }) => measure.kind === 'absent') ? (
      <p className="t-caption">
        gnomAD has no record of this variant. That does not prove that the site was tested. Check the
        coverage before you tick &quot;Absent&quot;.
      </p>
    ) : null;
  }
  const { reading, filteringFrequency, warnings, origin } = found;
  if (!reading) {
    return <p className="t-caption">gnomAD tested no alleles in a continental group at this site.</p>;
  }
  const { highest } = reading;
  return (
    <div className="notice" role="note" aria-label="Values found in gnomAD">
      <span className="t-caption">
        {origin}. Highest continental group: {groupText(highest)}.{' '}
        {filteringFrequency === null
          ? 'gnomAD gives no filtering frequency (FAF95).'
          : `Filtering frequency (FAF95): ${filteringFrequency.toExponential(3)}.`}
      </span>
      <PopulationCautions reading={reading} warnings={warnings} />
      <button
        id="btn-helper-pop-use-found"
        type="button"
        className="btn secondary sm"
        onClick={() =>
          onUse({
            frequency: String(highest.frequency),
            alleles: String(highest.tested),
            faf95: filteringFrequency === null ? '' : String(filteringFrequency),
            origin,
          })
        }
      >
        Copy these values into the boxes
      </button>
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
  return foundScores(findings, toolId).map(({ origin, value }, idx) => (
    <button
      key={origin}
      id={`btn-helper-predictor-use-found-${idx}`}
      type="button"
      className="btn secondary sm"
      style={{ alignSelf: 'flex-start' }}
      onClick={() => onUse(String(value), origin)}
    >
      Copy the found score {value} ({origin})
    </button>
  ));
}
