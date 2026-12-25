import { Simulation } from './Simulation';
import { CombiningTableCard } from './CombiningTableCard';
import { ReportComparison } from './ReportComparison';
import { ReportTimeline } from './ReportTimeline';
import { classKeyFromLabel, formatPoints, isAssessmentWithheld } from '../../lib/format';
import type { Criterion, Assessment, CaseFile, PictureMode, StepId } from '../../lib/types';
import { IconDownload, IconPrinter } from '../Icons';
import { PageFrame } from '../PageFrame';
import { ResultVisuals } from '../ResultVisuals';
import { RuleStatusPill } from '../RuleStatusPill';

interface ResultStepProps {
  list: Criterion[];
  commit: (next: CaseFile) => string | null;
  caseFile: CaseFile;
  assessment: Assessment;
  pictureMode: PictureMode;
  onChangePictureMode: (mode: PictureMode) => void;
  onSave: () => void;
  onGoTo: (step: StepId) => void;
}

export function ResultStep({
  list, commit, caseFile,
  assessment,
  pictureMode,
  onChangePictureMode,
  onSave,
  onGoTo,
}: ResultStepProps) {
  const isWithheld = isAssessmentWithheld(assessment);
  const classKey = classKeyFromLabel(assessment.classification);
  const title = assessment.classification ?? (isWithheld ? 'Class withheld' : 'No class yet');

  return (
    <PageFrame
      step="result"
      title={title}
      assessment={assessment}
      onGoTo={onGoTo}
      tools={
        <div className="seg" role="group" aria-label="Result visualization mode">
          {(['dial', 'column', 'track'] as const).map((mode) => (
            <button
              key={mode}
              id={`btn-pic-${mode}`}
              type="button"
              aria-pressed={pictureMode === mode}
              onClick={() => onChangePictureMode(mode)}
            >
              {mode === 'dial' ? 'Dial' : mode === 'column' ? 'Column' : 'Track'}
            </button>
          ))}
        </div>
      }
      footerRight={
        <button id="btn-result-save" type="button" className="btn primary" onClick={onSave}>
          <IconDownload size={15} />
          Save case
        </button>
      }
    >
      <div className="print-context">
        <h2>ClassiVAR research summary</h2>
        <p>For research only. This is not a clinical report.</p>
        <p>
          {[
            [caseFile.variant.trim(), caseFile.gene.trim()].filter(Boolean).join(' '),
            [caseFile.condition?.name.trim(), caseFile.condition?.mondo?.trim()].filter(Boolean).join(' '),
          ].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="result-hero">
        <div style={{ flex: '1 1 300px', minWidth: 0 }}>
          <ResultVisuals assessment={assessment} mode={pictureMode} width={340} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: '1 1 240px' }}>
          {assessment.classification ? (
            <>
              <div>
                <span className={`class-badge ${classKey ?? 'vus'}`} style={{ fontSize: '14px' }}>
                  {assessment.classification}
                </span>
              </div>
              <div className="row" style={{ alignItems: 'baseline', gap: '8px' }}>
                <span className="t-figure" style={{ fontSize: '34px', lineHeight: '40px' }}>
                  {formatPoints(assessment.points)}
                </span>
                <span className="t-body" style={{ color: 'var(--muted-foreground)' }}>
                  points
                </span>
              </div>
            </>
          ) : isWithheld ? (
            <p className="t-display">Class withheld</p>
          ) : (
            <p className="t-display" style={{ color: 'var(--muted-foreground)' }}>
              No class yet
            </p>
          )}

          <div>
            <RuleStatusPill status={assessment.status} />
          </div>

          {caseFile.gene_decision === 'not_established' ? (
            <span className="t-caption">
              Gene–disease validity is marked doubtful: pathogenic results are shown as VUS.
            </span>
          ) : null}
        </div>
      </div>

      {isWithheld ? (
        <div className="notice warning" role="alert">
          <strong>Why the class is withheld</strong>
          {assessment.reasons.map((reason, idx) => (
            <span key={idx}>{reason}</span>
          ))}
        </div>
      ) : null}

      {!assessment.classification && !isWithheld ? (
        <div className="cv-sunken">
          <p className="t-body">
            Apply at least one counted criterion in{' '}
            <button
              id="btn-jump-criteria"
              type="button"
              className="btn quiet sm"
              onClick={() => onGoTo('criteria')}
            >
              Step 4 · Criteria
            </button>{' '}
            to compute a classification.
          </p>
        </div>
      ) : null}

      {assessment.warnings.length > 0 ? (
        <div className="notice warning" role="note">
          <strong>Notes and warnings</strong>
          {assessment.warnings.map((warning, idx) => (
            <span key={idx}>{warning}</span>
          ))}
        </div>
      ) : null}

      <div className="result-grid">
        <div className="cv-card">
          <span className="t-label">Reasons &amp; explanation</span>
          {assessment.reasons.length === 0 ? (
            <p className="t-caption">No additional engine notes.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {assessment.reasons.map((reason, idx) => (
                <li key={idx} className="t-body">
                  {reason}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="cv-card">
          <span className="t-label">Applied criteria breakdown</span>
          {assessment.items.length === 0 ? (
            <p className="t-caption">No criteria applied yet.</p>
          ) : (
            <table className="breakdown-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Points</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {assessment.items.map((item) => (
                  <tr key={item.code}>
                    <td>
                      <span
                        className={`code-chip ${
                          !item.counted ? 'neutral' : item.points < 0 ? 'benign' : 'pathogenic'
                        }`}
                      >
                        {item.code}
                      </span>
                    </td>
                    <td className="t-figure">{formatPoints(item.points)}</td>
                    <td className="t-caption">{item.counted ? 'Counted' : 'Not counted'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <ReportComparison file={caseFile} status={assessment.status} commit={commit} />
      <CombiningTableCard file={caseFile} status={assessment.status} />
      <Simulation file={caseFile} list={list} />
      <ReportTimeline file={caseFile} status={assessment.status} list={list} commit={commit} />
      <div className="row">
        <button id="print-summary" className="btn secondary" onClick={() => window.print()}>
          <IconPrinter size={15} />
          Print research summary
        </button>
      </div>
    </PageFrame>
  );
}
