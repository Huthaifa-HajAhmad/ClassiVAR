import {
  angleForPoints,
  buildTrackSteps,
  buildWidenedScale,
  CLASS_LABELS,
  CLASS_SHORT,
  classKeyFromLabel,
  formatPoints,
  polarPoint,
  type TrackStep,
  type WidenedScale,
} from '../lib/format';
import type { Assessment, ClassKey } from '../lib/types';
import { zoneLook } from '../lib/zoneLook';

const CX = 120;
const CY = 112;
const OUTER_R = 84;
const INNER_R = 62;
/** Each zone reaches this far over its neighbours, so no gap shows between them. */
const OVERLAP = 0.025;

type Scale = Pick<WidenedScale, 'min' | 'max'>;

function arcPath(radius: number, startAngle: number, endAngle: number): string {
  const [x0, y0] = polarPoint(CX, CY, radius, startAngle);
  const [x1, y1] = polarPoint(CX, CY, radius, endAngle);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${radius} ${radius} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function DialZone({ zone, classKey, scale: { min, max } }: {
  zone: WidenedScale['zones'][number];
  classKey: ClassKey | null;
  scale: Scale;
}) {
  const startAngle = angleForPoints(zone.from, min, max);
  const endAngle = angleForPoints(zone.to, min, max);
  const [labelX, labelY] = polarPoint(CX, CY, OUTER_R + 20, (startAngle + endAngle) / 2);
  const look = zoneLook(zone.key, classKey, 0.35);

  return (
    <g>
      <path
        d={arcPath(OUTER_R, startAngle - OVERLAP, endAngle + OVERLAP)}
        fill="none"
        stroke={look.color}
        strokeWidth={look.isActive ? 20 : 14}
        opacity={look.opacity}
      />
      <text
        x={labelX.toFixed(1)}
        y={labelY.toFixed(1)}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize="12"
        fontWeight="600"
        fontFamily="var(--font-mono)"
        fill="var(--muted-foreground)"
      >
        {CLASS_SHORT[zone.key]}
      </text>
    </g>
  );
}

/** One counted criterion on the inner ring. */
function DialStep({ step, scale: { min, max } }: { step: TrackStep; scale: Scale }) {
  const startAngle = angleForPoints(Math.min(step.from, step.to), min, max);
  const endAngle = angleForPoints(Math.max(step.from, step.to), min, max);
  return (
    <path
      d={arcPath(INNER_R, startAngle, endAngle)}
      fill="none"
      stroke={step.direction === 'benign' ? 'var(--benign)' : 'var(--pathogenic)'}
      strokeWidth="8"
      opacity="0.88"
    >
      <title>
        {step.code} {formatPoints(step.points)}
      </title>
    </path>
  );
}

function DialNeedle({ points, scale: { min, max } }: { points: number; scale: Scale }) {
  const [x, y] = polarPoint(CX, CY, OUTER_R - 8, angleForPoints(points, min, max));
  return (
    <g>
      <line
        x1={CX}
        y1={CY}
        x2={x.toFixed(1)}
        y2={y.toFixed(1)}
        stroke="var(--foreground)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx={CX} cy={CY} r="5.5" fill="var(--foreground)" />
    </g>
  );
}

export function ClassDial({ assessment, width = 264 }: { assessment: Assessment; width?: number }) {
  const classKey = classKeyFromLabel(assessment.classification);
  const steps = buildTrackSteps(assessment.items);
  const scale = buildWidenedScale(steps, assessment.classMinPoints);

  return (
    <svg
      viewBox="0 0 240 128"
      width="100%"
      style={{ maxWidth: `${width}px`, display: 'block' }}
      role="img"
      aria-label={
        classKey
          ? `Classification dial showing ${CLASS_LABELS[classKey]} at ${formatPoints(assessment.points)} points`
          : 'Classification dial with no active class'
      }
    >
      {scale.zones.map((zone) => <DialZone key={zone.key} zone={zone} classKey={classKey} scale={scale} />)}
      {steps.map((step) => <DialStep key={step.code} step={step} scale={scale} />)}
      {classKey ? (
        <DialNeedle points={assessment.points} scale={scale} />
      ) : (
        <circle cx={CX} cy={CY} r="4.5" fill="var(--muted-foreground)" opacity="0.5" />
      )}
    </svg>
  );
}
