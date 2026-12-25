import { useEffect, useRef, useState } from 'react';
import type { CaseReview, PredictorTable } from '../../generated/engine';
import { chosenTool } from '../../lib/predictionTool';

interface PredictionToolChoiceProps {
  tools: readonly PredictorTable[];
  review: CaseReview | undefined;
  onChoose: (toolId: string) => void;
}

/** The one prediction tool of this case. Until it is chosen, every score stays hidden. */
export function PredictionToolChoice({ tools, review, onChoose }: PredictionToolChoiceProps) {
  const [changing, setChanging] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  // The form and the button replace each other. Without this, a keyboard user would
  // start again at the top of the page after every answer.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    box.current?.querySelector<HTMLElement>('select, button')?.focus();
  });

  if (tools.length === 0) return null;
  const chosen = chosenTool(review, tools);
  const show = (form: boolean) => {
    moveFocus.current = true;
    setChanging(form);
  };
  return (
    <div ref={box}>
      {chosen && !changing ? (
        <ChosenTool name={chosen.name} onChange={() => show(true)} />
      ) : (
        <ToolForm
          key={chosen?.id}
          tools={tools}
          chosen={chosen}
          savedId={review?.prediction_tool}
          onCancel={() => show(false)}
          onChoose={(toolId) => {
            show(false);
            onChoose(toolId);
          }}
        />
      )}
    </div>
  );
}

function ChosenTool({ name, onChange }: { name: string; onChange: () => void }) {
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
      <span id="prediction-tool-name" className="t-body">
        Prediction tool: <strong>{name}</strong>
      </span>
      <button
        id="btn-change-prediction-tool"
        type="button"
        className="btn quiet sm"
        aria-describedby="prediction-tool-name"
        onClick={onChange}
      >
        Change tool
      </button>
    </div>
  );
}

function ToolAdvice({ chosen, savedId }: { chosen: PredictorTable | null; savedId: string | undefined }) {
  const advice = chosen
    ? `You have already seen scores. Change the tool only when ${chosen.name} cannot answer the question for this variant, and write why in the reason of the criterion. A criterion you applied stays as it is.`
    : 'Choose one prediction tool before you see its result, and use it for the whole case. Scores stay hidden until then.';
  return (
    <>
      {savedId && !chosen ? (
        <span className="t-caption">
          This case was saved with the tool &quot;{savedId}&quot;. The loaded rules have no limits for it.
        </span>
      ) : null}
      <span className="t-caption">{advice}</span>
    </>
  );
}

function ToolForm({
  tools,
  chosen,
  savedId,
  onCancel,
  onChoose,
}: {
  tools: readonly PredictorTable[];
  chosen: PredictorTable | null;
  savedId: string | undefined;
  onCancel: () => void;
  onChoose: (toolId: string) => void;
}) {
  const [selected, setPicked] = useState(chosen?.id ?? '');
  // Other rules can load while this form is open. A tool they lack is no longer picked.
  const picked = tools.some(({ id }) => id === selected) ? selected : '';
  const column = { display: 'flex', flexDirection: 'column', gap: '8px' } as const;
  return (
    <div className="cv-sunken" style={column} role="group" aria-label="Choose one prediction tool">
      <ToolAdvice chosen={chosen} savedId={savedId} />
      <div className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
        <select
          id="prediction-tool-select"
          className="select"
          aria-label="Prediction tool"
          value={picked}
          onChange={(e) => setPicked(e.target.value)}
        >
          <option value="" disabled>Choose a tool…</option>
          {tools.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
        <button id="btn-use-prediction-tool" type="button" className="btn secondary sm" disabled={!picked} onClick={() => onChoose(picked)}>
          Use this tool
        </button>
        {chosen ? (
          <button id="btn-keep-prediction-tool" type="button" className="btn quiet sm" onClick={onCancel}>
            Keep {chosen.name}
          </button>
        ) : null}
      </div>
    </div>
  );
}
