import { useCriterionEditor, type CriterionEditorInput } from '../../hooks/useCriterionEditor';
import { formatStrength } from '../../lib/criteria';
import type { CriterionDetail, GuideStrengthResult, RuleSource } from '../../reviewEngine';
import {
  GeneLevelField,
  GuideField,
  ReasonField,
  SourceLine,
  StrengthField,
  StrengthHistory,
} from './CriterionEditorFields';

interface CriterionEditorProps extends CriterionEditorInput {
  detail?: CriterionDetail;
  sources?: RuleSource[];
  onCancel: () => void;
}

function DiscouragedNote({ code }: { code: string }) {
  return (
    <div className="notice warning" role="note">
      ClinGen recommends against counting {code}. If applied, it is listed for
      documentation without adding points.
    </div>
  );
}

function EngineReading({ reading }: { reading: GuideStrengthResult | null }) {
  if (!reading) return null;
  return (
    <div className="notice" role="status">
      {reading.strength
        ? `Engine strength: ${formatStrength(reading.strength)}`
        : reading.reason ?? 'This combination does not apply.'}
    </div>
  );
}

/** The questions whose answers set the strength, and what the engine reads from them. */
function GuideQuestions({ criterion, detail, editor }: Pick<CriterionEditorProps, 'criterion' | 'detail'> & {
  editor: ReturnType<typeof useCriterionEditor>;
}) {
  const { code } = criterion;
  const { geneLevel, situation } = editor.answers;
  return (
    <>
      {editor.hasGeneLevels ? (
        <GeneLevelField
          code={code}
          levels={detail?.geneLevels ?? criterion.geneLevels.map((level) => ({ ...level, steps: 0 }))}
          value={geneLevel}
          onChange={(next) => editor.answerGuide({ geneLevel: next })}
        />
      ) : null}
      {editor.hasGuides ? (
        <GuideField
          code={code}
          guides={detail?.guides ?? criterion.guides}
          value={situation}
          onChange={(next) => editor.answerGuide({ situation: next })}
        />
      ) : null}
      <EngineReading reading={editor.engineReading} />
    </>
  );
}

/** The paper behind the strength, or else the one behind the criterion. */
function sourceOf(detail: CriterionDetail | undefined, sources: RuleSource[] = []): RuleSource | undefined {
  const find = (id: string | null | undefined) => sources.find((s) => s.id === id);
  return find(detail?.strengthSource) ?? find(detail?.source);
}

export function CriterionEditor(props: CriterionEditorProps) {
  const { criterion, detail, sources, onCancel } = props;
  const { code } = criterion;
  const editor = useCriterionEditor(props);
  const { strength, reason } = editor.answers;
  const source = sourceOf(detail, sources);

  return (
    <form className="crit-editor" onSubmit={editor.submit} aria-label={`Configure ${code}`}>
      {criterion.discouraged ? <DiscouragedNote code={code} /> : null}
      {detail?.note ? <p className="t-caption">{detail.note}</p> : null}
      <StrengthHistory detail={detail} />
      <GuideQuestions criterion={criterion} detail={detail} editor={editor} />
      <StrengthField criterion={criterion} detail={detail} value={strength} onChange={(next) => editor.change({ strength: next })} />
      <ReasonField criterion={criterion} detail={detail} strength={strength} value={reason} onChange={(next) => editor.change({ reason: next })} />
      {source ? <SourceLine source={source} /> : null}

      {editor.error ? (
        <div className="notice warning" role="alert">
          {editor.error}
        </div>
      ) : null}

      <div className="row end">
        <button id={`btn-cancel-${code}`} type="button" className="btn quiet sm" onClick={onCancel}>
          Cancel
        </button>
        <button id={`btn-apply-${code}`} type="submit" className="btn secondary sm">
          Apply {code}
        </button>
      </div>
    </form>
  );
}
