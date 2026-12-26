import { useState } from 'react';
import { assess } from '../../engine';
import { formatStrength } from '../../lib/criteria';
import { formatPoints, isAssessmentWithheld } from '../../lib/format';
import type { CaseFile, Criterion, Strength } from '../../lib/types';

function preview(file: CaseFile, code: string, value: Strength | 'remove') {
  const today = file.today.flatMap(item => {
    if (item.code !== code) return [item];
    return value === 'remove' ? [] : [{ ...item, strength: value }];
  });
  try {
    const result = assess({ ...file, today });
    const label = result.classification ?? (isAssessmentWithheld(result) ? 'Class withheld' : 'No class yet');
    return `Hypothetical result · ${label} · ${formatPoints(result.points)} points · ${result.status}. ${result.reasons.join(' ')}`;
  } catch (error) {
    return `Cannot simulate this change. ${String(error)}`;
  }
}

export function Simulation({ file, list }: { file: CaseFile; list: Criterion[] }) {
  const [trial, setTrial] = useState<{ code: string; value: Strength | 'remove' | '' }>({ code: '', value: '' });
  if (!file.today.length) return null;
  return <section className="simulation cv-card" aria-labelledby="simulation-title">
    <h2 id="simulation-title" className="t-heading">What if one criterion changed?</h2>
    <p className="t-caption">Try one change at a time. The case and printed summary stay unchanged.</p>
    <div className="form-grid">
      {file.today.map(item => {
        const rule = list.find(entry => entry.code === item.code);
        return <label className="field-stack" key={item.code}>
          <span className="t-label code-title"><span className="code-chip neutral">{item.code}</span> <span>{rule?.title}</span></span>
          <select className="select" aria-label={`Simulate ${item.code}`}
            value={trial.code === item.code ? trial.value : ''}
            onChange={event => setTrial({ code: item.code, value: event.target.value as Strength | 'remove' | '' })}>
            <option value="">Current · {formatStrength(item.strength)}</option>
            {!rule?.guides.length && rule?.strengths.filter(s => s !== item.strength).map(s =>
              <option key={s} value={s}>{formatStrength(s)}</option>)}
            <option value="remove">Remove</option>
          </select>
        </label>;
      })}
    </div>
    <output className="t-body">{trial.value && preview(file, trial.code, trial.value)}</output>
  </section>;
}
