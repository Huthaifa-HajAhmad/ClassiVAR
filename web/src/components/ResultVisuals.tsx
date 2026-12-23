import {
  angleForPoints,
  buildTrackSteps,
  buildWidenedScale,
  CLASS_LABELS,
  CLASS_SHORT,
  classKeyFromLabel,
  formatPoints,
  polarPoint,
  summarizeTrackSteps,
} from '../lib/format';
import type { Assessment, ClassKey, PictureMode } from '../lib/types';

interface ResultVisualsProps {
  assessment: Assessment;
  mode: PictureMode;
  width?: number;
}

const ZONE_COLOR: Record<ClassKey, string> = {
  benign: 'var(--class-b-fill)',
  likely_benign: 'var(--class-lb-fill)',
  vus: 'var(--class-vus-fill)',
  likely_pathogenic: 'var(--class-lp-fill)',
  pathogenic: 'var(--class-p-fill)',
};

function DialView({ assessment, width = 264 }: { assessment: Assessment; width?: number }) {
  const classKey = classKeyFromLabel(assessment.classification);
  const steps = buildTrackSteps(assessment.items);
  const { min, max, zones } = buildWidenedScale(steps, assessment.classMinPoints);
  const cx = 120;
  const cy = 112;
  const outerR = 84;
  const innerR = 62;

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
      {zones.map((zone) => {
        const startAngle = angleForPoints(zone.from, min, max);
        const endAngle = angleForPoints(zone.to, min, max);
        const gap = 0.025;
        const [x0, y0] = polarPoint(cx, cy, outerR, startAngle - gap);
        const [x1, y1] = polarPoint(cx, cy, outerR, endAngle + gap);
        const [lx, ly] = polarPoint(cx, cy, outerR + 20, (startAngle + endAngle) / 2);
        const isActive = classKey === zone.key;
        const opacity = classKey === null ? 0.35 : isActive ? 1 : 0.42;

        return (
          <g key={zone.key}>
            <path
              d={`M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${outerR} ${outerR} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`}
              fill="none"
              stroke={classKey === null ? 'var(--muted)' : ZONE_COLOR[zone.key]}
              strokeWidth={isActive ? 20 : 14}
              opacity={opacity}
            />
            <text
              x={lx.toFixed(1)}
              y={ly.toFixed(1)}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="10"
              fontWeight="600"
              fontFamily="var(--font-mono)"
              fill="var(--muted-foreground)"
            >
              {CLASS_SHORT[zone.key]}
            </text>
          </g>
        );
      })}

      {steps.map((step) => {
        const a0 = angleForPoints(Math.min(step.from, step.to), min, max);
        const a1 = angleForPoints(Math.max(step.from, step.to), min, max);
        const [x0, y0] = polarPoint(cx, cy, innerR, a0);
        const [x1, y1] = polarPoint(cx, cy, innerR, a1);
        const color = step.direction === 'benign' ? 'var(--benign)' : 'var(--pathogenic)';
        return (
          <path
            key={step.code}
            d={`M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${innerR} ${innerR} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`}
            fill="none"
            stroke={color}
            strokeWidth="8"
            opacity="0.88"
          >
            <title>
              {step.code} {formatPoints(step.points)}
            </title>
          </path>
        );
      })}

      {classKey ? (() => {
        const needleAngle = angleForPoints(assessment.points, min, max);
        const [nx, ny] = polarPoint(cx, cy, outerR - 8, needleAngle);
        return (
          <g>
            <line
              x1={cx}
              y1={cy}
              x2={nx.toFixed(1)}
              y2={ny.toFixed(1)}
              stroke="var(--foreground)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy} r="5.5" fill="var(--foreground)" />
          </g>
        );
      })() : (
        <circle cx={cx} cy={cy} r="4.5" fill="var(--muted-foreground)" opacity="0.5" />
      )}
    </svg>
  );
}

function ColumnView({ assessment }: { assessment: Assessment }) {
  const classKey = classKeyFromLabel(assessment.classification);
  const steps = buildTrackSteps(assessment.items);
  const { min, max, zones, thresholds } = buildWidenedScale(steps, assessment.classMinPoints);
  const span = Math.max(1, max - min);
  const pct = (value: number) => `${((value - min) / span) * 100}%`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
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
        {zones.map((zone) => {
          const left = ((zone.from - min) / span) * 100;
          const width = ((zone.to - zone.from) / span) * 100;
          const isActive = classKey === zone.key;
          return (
            <div
              key={zone.key}
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: `${left}%`,
                width: `${width}%`,
                background: classKey === null ? 'var(--muted)' : ZONE_COLOR[zone.key],
                opacity: classKey === null ? 0.45 : isActive ? 1 : 0.42,
              }}
              title={`${CLASS_LABELS[zone.key]} (${formatPoints(zone.from)} to ${formatPoints(zone.to)})`}
            />
          );
        })}
        {classKey ? (
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: pct(assessment.points),
              width: '3px',
              background: 'var(--foreground)',
              transform: 'translateX(-1.5px)',
            }}
          />
        ) : null}
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="t-caption t-figure">{formatPoints(min)}</span>
        <span className="t-caption t-figure">{formatPoints(thresholds.likelyBenign)} LB</span>
        <span className="t-caption t-figure">{formatPoints(thresholds.vus)} VUS</span>
        <span className="t-caption t-figure">{formatPoints(thresholds.likelyPathogenic)} LP</span>
        <span className="t-caption t-figure">{formatPoints(thresholds.pathogenic)} P</span>
        <span className="t-caption t-figure">{formatPoints(max)}</span>
      </div>
    </div>
  );
}

function TrackView({ assessment }: { assessment: Assessment }) {
  const steps = buildTrackSteps(assessment.items);
  const { min, max } = buildWidenedScale(steps, assessment.classMinPoints);
  const span = Math.max(1, max - min);
  const summary = summarizeTrackSteps(steps);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
      {steps.length === 0 ? (
        <p className="t-caption">No counted evidence blocks to draw yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {steps.map((step) => {
            const left = ((Math.min(step.from, step.to) - min) / span) * 100;
            const width = Math.max(2, (Math.abs(step.points) / span) * 100);
            const isBenign = step.direction === 'benign';
            return (
              <div
                key={step.code}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '92px minmax(0, 1fr) 54px',
                  gap: '8px',
                  alignItems: 'center',
                }}
              >
                <span className={`code-chip ${isBenign ? 'benign' : 'pathogenic'}`}>
                  {step.code} {formatPoints(step.points)}
                </span>
                <div
                  style={{
                    position: 'relative',
                    height: '18px',
                    borderRadius: '6px',
                    background: 'var(--secondary)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      top: '2px',
                      bottom: '2px',
                      left: `${left}%`,
                      width: `${width}%`,
                      borderRadius: '4px',
                      background: isBenign ? 'var(--benign)' : 'var(--pathogenic)',
                    }}
                  />
                </div>
                <span className="t-caption t-figure" style={{ textAlign: 'right' }}>
                  = {formatPoints(step.to)}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <p className="t-caption">{summary}</p>
    </div>
  );
}

export function ResultVisuals({ assessment, mode, width }: ResultVisualsProps) {
  if (mode === 'column') return <ColumnView assessment={assessment} />;
  if (mode === 'track') return <TrackView assessment={assessment} />;
  return <DialView assessment={assessment} width={width} />;
}
