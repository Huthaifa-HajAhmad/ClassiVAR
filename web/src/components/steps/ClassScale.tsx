import { CLASS_LABELS, classKeyFromLabel, formatPoints } from '../../lib/format';
import type { Assessment, ClassKey, ClassMinPoints } from '../../lib/types';

/** Lowest class first. The limits come from the engine (`classMinPoints`), never from this file. */
const ORDER: ClassKey[] = ['benign', 'likely_benign', 'vus', 'likely_pathogenic', 'pathogenic'];

/** The points a class starts from. Benign has no start: it is everything below the next class. */
const LOWER_LIMIT: Record<ClassKey, (limits: ClassMinPoints) => number | null> = {
  benign: () => null,
  likely_benign: (limits) => limits.likelyBenign,
  vus: (limits) => limits.vus,
  likely_pathogenic: (limits) => limits.likelyPathogenic,
  pathogenic: (limits) => limits.pathogenic,
};

function limitText(key: ClassKey, limits: ClassMinPoints): string {
  const from = LOWER_LIMIT[key](limits);
  return from === null ? `below ${formatPoints(limits.likelyBenign)}` : `from ${formatPoints(from)}`;
}

function distance(count: number, target: ClassKey, direction: 'more' | 'fewer'): string {
  return `${count} ${direction} ${count === 1 ? 'point' : 'points'} would give ${CLASS_LABELS[target]}.`;
}

/** The class the points alone reach. A doubtful gene link can hold the class shown below it. */
function classOfPoints(points: number, limits: ClassMinPoints): ClassKey {
  return ORDER.findLast((key) => points >= (LOWER_LIMIT[key](limits) ?? -Infinity)) ?? 'benign';
}

/** Whole points to the next class up and to the next class down, from the current points. */
function distances(key: ClassKey, points: number, limits: ClassMinPoints): string[] {
  const index = ORDER.indexOf(key);
  const texts: string[] = [];
  const up = ORDER[index + 1];
  const upFrom = up ? LOWER_LIMIT[up](limits) : null;
  if (up && upFrom !== null && upFrom > points) texts.push(distance(upFrom - points, up, 'more'));
  const down = ORDER[index - 1];
  const ownFrom = LOWER_LIMIT[key](limits);
  if (down && ownFrom !== null) texts.push(distance(points - ownFrom + 1, down, 'fewer'));
  return texts;
}

/** The five classes with the points each starts from, the current one marked, and the points to the next classes. */
export function ClassScale({ assessment }: { assessment: Assessment }) {
  const key = classKeyFromLabel(assessment.classification);
  if (!key) return null;
  const limits = assessment.classMinPoints;
  const reached = classOfPoints(assessment.points, limits);
  // When something other than the points decides the class, a distance in points would be wrong.
  const notes = reached === key
    ? distances(key, assessment.points, limits)
    : [`The points alone would give ${CLASS_LABELS[reached]}.`];

  return (
    <section className="class-scale-section" aria-labelledby="class-scale-title">
      <h2 id="class-scale-title" className="t-heading">Where the points put this result</h2>
      <ol className="class-scale" aria-label="Class limits">
        {ORDER.map((step) => {
          const current = step === key;
          return (
            <li
              key={step}
              className={current ? `class-scale-step ${step} current` : `class-scale-step ${step}`}
              aria-current={current ? 'true' : undefined}
            >
              <span className="t-label">{CLASS_LABELS[step]}</span>{' '}
              <span className="t-caption">{limitText(step, limits)}</span>
              {current ? <span className="t-caption strong">Current class</span> : null}
              {step === reached && !current ? <span className="t-caption strong">Points reach here</span> : null}
            </li>
          );
        })}
      </ol>
      {notes.map((text) => (
        <p key={text} className="t-caption">{text}</p>
      ))}
    </section>
  );
}
