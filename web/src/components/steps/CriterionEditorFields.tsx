import { formatStrength, isAboveDefault, MAX_REASON_CHARS, safeSourceUrl } from '../../lib/criteria';
import { formatPoints } from '../../lib/format';
import type { Criterion, Strength } from '../../lib/types';
import type { CriterionDetail, RuleSource } from '../../reviewEngine';

interface FieldProps<T> {
  value: T;
  onChange: (next: T) => void;
}

/** How the published strength differs from the 2015 paper, and its limit. */
export function StrengthHistory({ detail }: { detail?: CriterionDetail }) {
  if (!detail) return null;
  const limit = detail.maxStrength ? formatStrength(detail.maxStrength) : null;
  if (detail.originalStrength) {
    return (
      <p className="t-caption">
        2015 default: {formatStrength(detail.originalStrength)} → today:{' '}
        {formatStrength(detail.defaultStrength)}
        {limit ? ` (limit: ${limit})` : ''}.
      </p>
    );
  }
  return limit ? <p className="t-caption">Published strength limit: {limit}.</p> : null;
}

interface GeneLevelFieldProps extends FieldProps<string> {
  code: string;
  levels: { id: string; label: string; steps: number | null }[];
}

export function GeneLevelField({ code, levels, value, onChange }: GeneLevelFieldProps) {
  return (
    <>
      <div className="field">
        <label htmlFor={`gene-level-${code}`} className="t-label">
          Gene-level mechanism
        </label>
        <select
          id={`gene-level-${code}`}
          className="select"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${code} gene-level mechanism`}
        >
          <option value="">Choose gene-level answer…</option>
          {levels.map((gl) => (
            <option key={gl.id} value={gl.id}>
              {gl.label}
              {gl.steps === null ? ' (does not apply)' : ''}
            </option>
          ))}
        </select>
      </div>
      <p className="t-caption">
        Choose both the gene-level answer and variant situation. The engine checks that they
        agree with the selected strength before applying.
      </p>
    </>
  );
}

interface GuideFieldProps extends FieldProps<string> {
  code: string;
  guides: { id: string; label: string; strength?: Strength | null }[];
}

export function GuideField({ code, guides, value, onChange }: GuideFieldProps) {
  return (
    <div className="field">
      <label htmlFor={`guide-${code}`} className="t-label">
        Variant situation
      </label>
      <select
        id={`guide-${code}`}
        className="select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={`${code} guide situation`}
      >
        <option value="">Choose situation…</option>
        {guides.map((guide) => (
          <option key={guide.id} value={guide.id}>
            {guide.label} ({guide.strength ? formatStrength(guide.strength) : 'does not apply'})
          </option>
        ))}
      </select>
    </div>
  );
}

interface StrengthContext {
  criterion: Criterion;
  detail?: CriterionDetail;
  strength: Strength;
}

interface StrengthFieldProps extends FieldProps<Strength> {
  criterion: Criterion;
  detail?: CriterionDetail;
}

export function StrengthField({ criterion, detail, value, onChange }: StrengthFieldProps) {
  return (
    <div className="field">
      <label htmlFor={`strength-${criterion.code}`} className="t-label">
        Strength
      </label>
      <select
        id={`strength-${criterion.code}`}
        className="select"
        value={value}
        onChange={(e) => onChange(e.target.value as Strength)}
        aria-label={`${criterion.code} strength`}
      >
        {criterion.strengths.map((s) => {
          const pts = detail?.points[s];
          return (
            <option key={s} value={s}>
              {formatStrength(s)}{pts !== undefined ? ` (${formatPoints(pts)} pts)` : ''}
            </option>
          );
        })}
      </select>
    </div>
  );
}

export function ReasonField({
  criterion: { code, defaultStrength },
  detail,
  strength,
  value,
  onChange,
}: FieldProps<string> & StrengthContext) {
  const raised = isAboveDefault(detail?.points, strength, defaultStrength);
  return (
    <div className="field field-top">
      <label htmlFor={`reason-${code}`} className="t-label">
        Evidence note / reason
      </label>
      <div className="stack-1">
        <textarea
          id={`reason-${code}`}
          className="textarea"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Explain why this criterion applies (no patient identifiers)."
          aria-label={`Reason for ${code}`}
          maxLength={MAX_REASON_CHARS}
        />
        {raised && !value.trim() ? (
          <span className="t-caption" role="status">
            No reason is recorded for using a strength above the default.
          </span>
        ) : null}
        <span className="t-caption align-right">
          {value.length} / {MAX_REASON_CHARS}
        </span>
      </div>
    </div>
  );
}

export function SourceLine({ source }: { source: RuleSource }) {
  const url = safeSourceUrl(source.url);
  return (
    <p className="t-caption">
      Source: {source.citation}
      {url ? (
        <>
          {' '}
          <a className="inline-link" href={url} target="_blank" rel="noreferrer">
            Open source
          </a>
        </>
      ) : null}
    </p>
  );
}
