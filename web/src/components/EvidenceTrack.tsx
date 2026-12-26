import { buildTrackSteps, buildWidenedScale, formatPoints, summarizeTrackSteps, type TrackStep } from '../lib/format';
import type { Assessment } from '../lib/types';

function TrackBar({ left, width, color }: { left: number; width: number; color: string }) {
  return (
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
          background: color,
        }}
      />
    </div>
  );
}

function TrackRow({ step, min, span }: { step: TrackStep; min: number; span: number }) {
  return (
    <div className="track-row">
      <span className={`code-chip ${step.direction}`}>
        {step.code} {formatPoints(step.points)}
      </span>
      <TrackBar
        left={((Math.min(step.from, step.to) - min) / span) * 100}
        width={Math.max(2, (Math.abs(step.points) / span) * 100)}
        color={step.direction === 'benign' ? 'var(--benign)' : 'var(--pathogenic)'}
      />
      <span className="t-caption t-figure align-right">= {formatPoints(step.to)}</span>
    </div>
  );
}

/** Each counted criterion as a block that starts where the one before it ended. */
export function EvidenceTrack({ assessment }: { assessment: Assessment }) {
  const steps = buildTrackSteps(assessment.items);
  const { min, max } = buildWidenedScale(steps, assessment.classMinPoints);
  const span = Math.max(1, max - min);

  return (
    <div className="stack">
      {steps.length === 0 ? (
        <p className="t-caption">No counted evidence blocks to draw yet.</p>
      ) : (
        <div className="stack">
          {steps.map((step) => <TrackRow key={step.code} step={step} min={min} span={span} />)}
        </div>
      )}
      <p className="t-caption">{summarizeTrackSteps(steps)}</p>
    </div>
  );
}
