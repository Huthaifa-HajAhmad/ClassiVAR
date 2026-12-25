import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PredictorTable } from '../../generated/engine';
import initWasm from '../../pkg/classivar_wasm.js';
import { rulesBundle } from '../../reviewEngine';
import { engineBytes } from '../../test-fixtures/engineBytes';
import { PredictionToolChoice } from './PredictionToolChoice';

describe('PredictionToolChoice', () => {
  let tools: readonly PredictorTable[];

  beforeAll(async () => {
    await initWasm({ module_or_path: await engineBytes() });
    tools = rulesBundle().helpers.predictors;
  });

  function Harness({ saved }: { saved?: string }) {
    const [id, setId] = useState(saved);
    const review = { decisions: {}, facts: {}, ...(id ? { prediction_tool: id } : {}) };
    return <PredictionToolChoice tools={tools} review={review} onChoose={setId} />;
  }

  it('keeps the keyboard focus on the choice, and takes no focus when a page opens', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(document.body).toHaveFocus();
    await user.selectOptions(screen.getByLabelText('Prediction tool'), 'revel');
    await user.tab();
    await user.keyboard('{Enter}');
    const change = () => screen.getByRole('button', { name: 'Change tool' });
    expect(change()).toHaveFocus();
    expect(change()).toHaveAccessibleDescription('Prediction tool: REVEL');

    await user.keyboard('{Enter}');
    expect(screen.getByLabelText('Prediction tool')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Keep REVEL' }));
    expect(change()).toHaveFocus();
  });

  it('takes no focus when a case with a chosen tool opens', () => {
    render(<Harness saved="revel" />);
    expect(document.body).toHaveFocus();
  });

  it('names a saved tool that the loaded rules lack, and chooses nothing for the curator', () => {
    render(<Harness saved="tool-of-other-rules" />);
    expect(screen.getByText(/saved with the tool "tool-of-other-rules"/)).toBeInTheDocument();
    expect(screen.getByLabelText('Prediction tool')).toHaveValue('');
  });
});
