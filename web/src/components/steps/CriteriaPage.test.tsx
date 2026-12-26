import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import initWasm from '../../pkg/classivar_wasm.js';
import { resetCustomRules } from '../../reviewEngine';
import { CriteriaHarness, wasmNewCase } from '../../test-fixtures/criteriaHarness';
import { engineBytes } from '../../test-fixtures/engineBytes';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';

const row = (code: string) => within(document.getElementById(`crit-row-${code}`)!);

describe('Criteria page wording and movement', () => {
  beforeAll(async () => {
    await initWasm({ module_or_path: await engineBytes() });
  });

  const scrollTo = vi.fn();

  beforeEach(() => {
    resetCustomRules();
    vi.restoreAllMocks();
    window.scrollTo = scrollTo;
  });

  it('shows one "does not apply" status and offers an undo', async () => {
    const user = userEvent.setup();
    render(<CriteriaHarness initial={wasmNewCase()} />);
    await user.click(document.getElementById('btn-dna-BA1')!);
    expect(row('BA1').getAllByText(/does not apply/i)).toHaveLength(1);
    const undo = row('BA1').getByRole('button', { name: 'Undo: does not apply' });
    expect(undo).toHaveAttribute('aria-pressed', 'true');
    await user.click(undo);
    expect(row('BA1').getByRole('button', { name: 'Does not apply' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('offers reference-only criteria for reading, without review decisions', async () => {
    const user = userEvent.setup();
    render(<CriteriaHarness initial={wasmNewCase()} />);
    await user.click(document.getElementById('btn-criteria-all')!);
    expect(row('PP5').getByRole('button', { name: /read pp5/i })).toBeInTheDocument();
    expect(document.getElementById('btn-dna-PP5')).toBeNull();
    expect(document.getElementById('btn-defer-BP6')).toBeNull();
    expect(row('PVS1').getByText('Has strength questions')).toBeInTheDocument();
    expect(screen.getAllByText(/\+ marks evidence towards pathogenic/i)).toHaveLength(1);
  });

  it('hints that no reason is recorded for a strength above the default, without blocking', async () => {
    const user = userEvent.setup();
    render(<CriteriaHarness initial={wasmNewCase()} />);
    await user.click(document.getElementById('btn-criteria-all')!);
    await user.click(document.getElementById('btn-review-PP3')!);
    const hint = /no reason is recorded/i;
    expect(screen.queryByText(hint)).toBeNull();
    await user.selectOptions(document.getElementById('strength-PP3')!, 'moderate');
    expect(screen.getByText(hint)).toBeInTheDocument();
    expect(document.getElementById('btn-apply-PP3')).toBeEnabled();
    await user.type(document.getElementById('reason-PP3')!, 'Checked');
    expect(screen.queryByText(hint)).toBeNull();
  });

  it('shows the checked protein name beside the facts and answers nothing', async () => {
    const user = userEvent.setup();
    render(<CriteriaHarness initial={{ ...wasmNewCase(), gene: 'RYR1', identity: REAL_RYR1_CASE.identity }} />);
    await user.click(document.getElementById('btn-facts-toggle')!);
    expect(screen.getByText(/The checked protein name is p\.Arg2452Trp/)).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { pressed: true, name: /consequence|splicing/i })).toHaveLength(0);
  });

  it('says plainly that the suggested list is the usual order when nothing points anywhere', async () => {
    const user = userEvent.setup();
    render(<CriteriaHarness initial={wasmNewCase()} />);
    await user.click(document.getElementById('btn-criteria-suggested')!);
    expect(screen.getByText(/nothing points to a particular step yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/deterministically/i)).toBeNull();
  });

  it('starts another group at the top of the page, on its title', async () => {
    const user = userEvent.setup();
    render(<CriteriaHarness initial={wasmNewCase()} />);
    for (const id of ['btn-group-predictors', 'btn-next-group']) {
      scrollTo.mockClear();
      await user.click(document.getElementById(id)!);
      expect(scrollTo).toHaveBeenCalledWith(0, 0);
      expect(document.getElementById('page-title-criteria')).toHaveFocus();
    }
  });

  it('keeps one main action on the page', async () => {
    const user = userEvent.setup();
    render(<CriteriaHarness initial={wasmNewCase()} />);
    await user.click(document.getElementById('btn-facts-toggle')!);
    await user.click(document.getElementById('btn-review-PM2')!);
    await user.click(document.getElementById('btn-toggle-custom-rules')!);
    expect(document.querySelectorAll('.btn.primary')).toHaveLength(1);
  });
});
