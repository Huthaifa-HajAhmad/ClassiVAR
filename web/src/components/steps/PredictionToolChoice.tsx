import { useState } from 'react';
import type { PredictorTable } from '../../generated/engine';

interface PredictionToolChoiceProps {
  tools: readonly PredictorTable[];
  chosen: PredictorTable | null;
  onChoose: (toolId: string) => void;
}

/** The one prediction tool of this case. Until it is chosen, every score stays hidden. */
export function PredictionToolChoice({ tools, chosen, onChoose }: PredictionToolChoiceProps) {
  const [changing, setChanging] = useState(false);
  if (tools.length === 0) return null;
  if (chosen && !changing) {
    return (
      <div className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
        <span className="t-body">
          Prediction tool: <strong>{chosen.name}</strong>
        </span>
        <button
          id="btn-change-prediction-tool"
          type="button"
          className="btn quiet sm"
          onClick={() => setChanging(true)}
        >
          Change tool
        </button>
      </div>
    );
  }
  return (
    <ToolForm
      tools={tools}
      chosen={chosen}
      onCancel={() => setChanging(false)}
      onChoose={(toolId) => {
        setChanging(false);
        onChoose(toolId);
      }}
    />
  );
}

function ToolForm({ tools, chosen, onCancel, onChoose }: PredictionToolChoiceProps & { onCancel: () => void }) {
  const [picked, setPicked] = useState(chosen?.id ?? '');
  return (
    <div className="notice" role="group" aria-label="Choose one prediction tool">
      <span className="t-caption">
        {chosen
          ? `You have already seen scores. Change the tool only when ${chosen.name} cannot answer the question for this variant, and write why in the reason of the criterion. A criterion you applied stays as it is.`
          : 'Choose one prediction tool before you see its result, and use it for the whole case. Scores stay hidden until then.'}
      </span>
      <div className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
        <select
          id="prediction-tool-select"
          className="select"
          aria-label="Prediction tool"
          value={picked}
          onChange={(e) => setPicked(e.target.value)}
        >
          <option value="" disabled>
            Choose a tool…
          </option>
          {tools.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <button
          id="btn-use-prediction-tool"
          type="button"
          className="btn secondary sm"
          disabled={!picked}
          onClick={() => onChoose(picked)}
        >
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
