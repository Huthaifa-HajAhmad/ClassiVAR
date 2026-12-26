import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import initWasm from '../../pkg/classivar_wasm.js';
import { rulesBundle, type HelperTables } from '../../reviewEngine';
import { engineBytes } from '../../test-fixtures/engineBytes';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import type { HelperActions } from './HelperLocusForms';
import { HelperPanel } from './HelperPanel';

const NOTHING_FOUND = { population: [], predictors: [], 'variant-type': [] };
const REVEL_CHOSEN = { decisions: {}, facts: {}, prediction_tool: 'revel' };

function makeActions(overrides: Partial<HelperActions> = {}): HelperActions {
  return {
    rivalsFor: () => [],
    isKept: () => false,
    appliedStrength: () => undefined,
    onApply: vi.fn(),
    onReplace: vi.fn(),
    onKeep: vi.fn(),
    onReconsider: vi.fn(),
    onChooseTool: vi.fn(),
    ...overrides,
  };
}

describe('what a helper offers', () => {
  let tables: HelperTables;

  beforeAll(async () => {
    await initWasm({ module_or_path: await engineBytes() });
    tables = rulesBundle().helpers;
  });

  function panel(helperKey: string, actions = makeActions()) {
    return render(
      <HelperPanel
        stepId={helperKey}
        helperKey={helperKey}
        tables={tables}
        defaultInheritance={null}
        ba1Exception={false}
        actions={actions}
        review={REVEL_CHOSEN}
        found={NOTHING_FOUND}
        grch38={REAL_RYR1_CASE.identity?.grch38}
      />,
    );
  }

  it('links to the gnomAD page of the variant, where the coverage of the site is', () => {
    panel('population');
    expect(screen.getByRole('link', { name: /open this variant in gnomad/i })).toHaveAttribute(
      'href',
      'https://gnomad.broadinstitute.org/variant/19-38500636-C-T?dataset=gnomad_r4',
    );
  });

  it('says a reading is applied, or offers to change its strength', async () => {
    const user = userEvent.setup();
    const { unmount } = panel('predictor', makeActions({ appliedStrength: () => 'strong' }));
    await user.type(screen.getByLabelText(/predictor score/i), '0.95');
    expect(screen.getByText('PP3 Strong is applied')).toBeInTheDocument();
    expect(document.getElementById('btn-helper-predictor-apply')).toBeNull();
    unmount();

    panel('predictor', makeActions({ appliedStrength: () => 'supporting' }));
    await user.type(screen.getByLabelText(/predictor score/i), '0.95');
    const change = screen.getByRole('button', { name: /change pp3 to strong/i });
    expect(change).toHaveClass('secondary');
  });

  it('calls the guideline table number a score, not points', async () => {
    const user = userEvent.setup();
    panel('pm3');
    await user.type(document.getElementById(`helper-pm3-${tables.pm3!.rows[0]!.id}`)!, '2');
    expect(screen.getByText(/^PM3 score [\d.]+ → PM3 /)).toBeInTheDocument();
    expect(screen.getByText(/comes from the guideline's own table/i)).toBeInTheDocument();
    expect(screen.queryByText(/pts/)).toBeNull();
  });

  it('points to the group that holds the PP1 and PP4 helper instead of showing it twice', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <HelperPanel
        stepId="case-data"
        helperKey={null}
        tables={tables}
        defaultInheritance={null}
        ba1Exception={false}
        review={undefined}
        found={NOTHING_FOUND}
        actions={makeActions()}
        locusHome={{ label: 'Segregation', onOpen }}
      />,
    );
    expect(document.getElementById('helper-locus-yield')).toBeNull();
    await user.click(screen.getByRole('button', { name: /PP1 \/ PP4 helper is in Segregation/i }));
    expect(onOpen).toHaveBeenCalled();
  });
});
