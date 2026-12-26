import {
  buildTrackSteps,
  buildWidenedScale,
  CLASS_LABELS,
  classKeyFromLabel,
  formatPoints,
  type WidenedScale,
} from '../lib/format';
import type { Assessment, ClassKey } from '../lib/types';
import { zoneLook } from '../lib/zoneLook';

interface Axis {
  min: number;
  /** The width of a number of points, in percent of the whole bar. */
  share: (points: number) => number;
}

function ColumnZone({ zone, classKey, axis }: {
  zone: WidenedScale['zones'][number];
  classKey: ClassKey | null;
  axis: Axis;
}) {
  const look = zoneLook(zone.key, classKey, 0.45);
  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: `${axis.share(zone.from - axis.min)}%`,
        width: `${axis.share(zone.to - zone.from)}%`,
        background: look.color,
        opacity: look.opacity,
      }}
      title={`${CLASS_LABELS[zone.key]} (${formatPoints(zone.from)} to ${formatPoints(zone.to)})`}
    />
  );
}

function PointsMarker({ points, axis }: { points: number; axis: Axis }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: `${axis.share(points - axis.min)}%`,
        width: '3px',
        background: 'var(--foreground)',
        transform: 'translateX(-1.5px)',
      }}
    />
  );
}

/** The points at the ends of the bar and at each class limit. */
function ColumnAxis({ scale: { min, max, thresholds } }: { scale: WidenedScale }) {
  return (
    <div className="row between">
      <span className="t-caption t-figure">{formatPoints(min)}</span>
      <span className="t-caption t-figure">{formatPoints(thresholds.likelyBenign)} LB</span>
      <span className="t-caption t-figure">{formatPoints(thresholds.vus)} VUS</span>
      <span className="t-caption t-figure">{formatPoints(thresholds.likelyPathogenic)} LP</span>
      <span className="t-caption t-figure">{formatPoints(thresholds.pathogenic)} P</span>
      <span className="t-caption t-figure">{formatPoints(max)}</span>
    </div>
  );
}

export function ClassColumn({ assessment }: { assessment: Assessment }) {
  const classKey = classKeyFromLabel(assessment.classification);
  const scale = buildWidenedScale(buildTrackSteps(assessment.items), assessment.classMinPoints);
  const span = Math.max(1, scale.max - scale.min);
  const axis: Axis = { min: scale.min, share: (points) => (points / span) * 100 };

  return (
    <div className="stack">
      <div
        role="img"
        aria-label={
          classKey
            ? `Points scale bar showing ${formatPoints(assessment.points)} points (${CLASS_LABELS[classKey]})`
            : 'Points scale bar with no active class'
        }
        style={{
          position: 'relative',
          height: '28px',
          borderRadius: '8px',
          overflow: 'hidden',
          border: '1px solid var(--border)',
          background: 'var(--secondary)',
        }}
      >
        {scale.zones.map((zone) => <ColumnZone key={zone.key} zone={zone} classKey={classKey} axis={axis} />)}
        {classKey ? <PointsMarker points={assessment.points} axis={axis} /> : null}
      </div>
      <ColumnAxis scale={scale} />
    </div>
  );
}
