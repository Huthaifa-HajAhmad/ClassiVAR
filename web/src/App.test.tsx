import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Assessment, CaseFile } from './lib/types';
import { REAL_RYR1_CASE, SAMPLE_CRITERIA } from './test-fixtures/realCase';
import { BUILTIN_CLASS_MIN_POINTS } from './test-fixtures/variantIntake';

vi.mock('./pkg/classivar_wasm.js', async importOriginal => ({
  ...await importOriginal<typeof import('./pkg/classivar_wasm.js')>(),
  report_history_json: () => '[null,null]',
  // These tests cover the screen when the engine cannot give its rule text or review plan.
  rules_bundle_json: () => { throw new Error('no rule text in this test'); },
  review_plan_json: () => { throw new Error('no review plan in this test'); },
}));

vi.mock('./engine', () => {
  const STATUS = 'UNVERIFIED rules v0.19.0-draft';
  const WEIGHTS: Record<string, number> = {
    supporting: 1,
    moderate: 2,
    strong: 4,
    very_strong: 8,
    stand_alone: 8,
  };
  const emptyCase = (): CaseFile => ({
    format: 2,
    app_version: '1.0.0',
    saved_on: '2026-12-21',
    rule_set: { id: 'acmg-amp-points', version: '0.19.0-draft' },
    variant: '',
    gene: '',
    gene_decision: 'not_decided',
    today: [],
    records: [],
    identity: null,
    condition: null,
  });

  function score(file: CaseFile): Assessment {
    const codes = new Set(file.today.map((t) => t.code));
    const items = file.today.map((t) => {
      const counted = t.code !== 'PP5' && t.code !== 'BP6';
      const mag = counted ? WEIGHTS[t.strength] ?? 0 : 0;
      const pts = t.code.startsWith('B') ? -mag : mag;
      return { code: t.code, points: pts, counted };
    });
    const points = items.reduce((sum, i) => sum + i.points, 0);
    if (codes.has('PM2') && codes.has('BA1')) {
      return {
        status: STATUS,
        points,
        classification: null,
        reasons: ['PM2 and BA1 conflict and cannot both be applied.'],
        items,
        warnings: [],
        classMinPoints: BUILTIN_CLASS_MIN_POINTS,
      };
    }
    const countedCount = items.filter((i) => i.counted).length;
    if (countedCount === 0) {
      return { status: STATUS, points: 0, classification: null, reasons: [], items, warnings: [], classMinPoints: BUILTIN_CLASS_MIN_POINTS };
    }
    let classification = 'Uncertain significance (VUS)';
    if (points >= 10) classification = 'Pathogenic';
    else if (points >= 6) classification = 'Likely pathogenic';
    else if (points <= -7) classification = 'Benign';
    else if (points <= -1) classification = 'Likely benign';
    return {
      status: STATUS,
      points,
      classification,
      reasons: ['Scored from curator-selected criteria.'],
      items,
      warnings: file.gene_decision === 'not_established' ? ['Gene validity is doubtful.'] : [],
      classMinPoints: BUILTIN_CLASS_MIN_POINTS,
    };
  }

  return {
    initEngine: vi.fn().mockResolvedValue(undefined),
    newCase: vi.fn(emptyCase),
    loadCase: vi.fn((text: string) => JSON.parse(text) as CaseFile),
    openCase: vi.fn((text: string) => {
      const caseFile = JSON.parse(text) as CaseFile;
      const notes: string[] = [];
      const today = caseFile.today.map((item) => {
        if (item.code === 'PP3' && item.strength === 'very_strong') {
          notes.push('PP3 lowered to Strong.');
          return { code: item.code, strength: 'strong' as const };
        }
        if (item.code === 'PM2' && item.strength === 'moderate') {
          notes.push('PM2 lowered to Supporting.');
          return { code: item.code, strength: 'supporting' as const };
        }
        return item;
      });
      return { caseFile: { ...caseFile, today }, notes, rulesNote: null, rulesDiffer: false };
    }),
    saveCase: vi.fn((file: CaseFile) => JSON.stringify(file, null, 2)),
    criteria: vi.fn(() => SAMPLE_CRITERIA),
    assess: vi.fn(score),
  };
});

import { assess } from './engine';
import { App } from './App';

describe('ClassiVAR App', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  it('starts each step at its top with the focus on its title, but not while editing', async () => {
    const user = userEvent.setup();
    const scroll = vi.mocked(vi.spyOn(window, 'scrollTo'));
    render(<App />);
    await screen.findByRole('button', { name: /^start$/i });
    expect(scroll).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /^start$/i }));
    await user.type(screen.getByLabelText(/variant coordinate/i), 'CA024770');
    expect(scroll).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /step 4: criteria/i }));
    expect(scroll).toHaveBeenCalledWith(0, 0);
    expect(document.getElementById('page-title-criteria')).toHaveFocus();

    await user.click(screen.getByRole('button', { name: /step 2: condition/i }));
    await user.click(document.getElementById('btn-back-variant')!);
    expect(document.getElementById('page-title-variant')).toHaveFocus();
  });

  it('removes the saved notice at the next edit and keeps a warning', async () => {
    const user = userEvent.setup();
    URL.createObjectURL = vi.fn(() => 'blob:case');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^start$/i }));
    await user.type(screen.getByLabelText(/variant coordinate/i), 'CA02477');
    await user.click(screen.getByRole('button', { name: /^save$/i }));
    expect(screen.getByText(/^Saved to /)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/variant coordinate/i), '0');
    expect(screen.queryByText(/^Saved to /)).toBeNull();

    vi.mocked(assess).mockImplementationOnce(() => {
      throw new Error('Engine rejected invalid combination.');
    });
    await user.type(screen.getByLabelText(/variant coordinate/i), '1');
    await user.type(screen.getByLabelText(/variant coordinate/i), '2');
    expect(document.querySelector('.notice.warning')).toHaveTextContent(/engine rejected/i);
  });

  it('returns to the start screen from the brand, asking first when there are unsaved edits', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^start$/i }));
    await user.click(screen.getByRole('button', { name: /classivar, back to start/i }));
    expect(screen.getByRole('heading', { name: /classify a variant/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^start$/i }));
    await user.type(screen.getByLabelText(/variant coordinate/i), 'CA024770');
    await user.click(screen.getByRole('button', { name: /classivar, back to start/i }));
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(screen.getByLabelText(/variant coordinate/i)).toHaveValue('CA024770');
    await user.click(screen.getByRole('button', { name: /classivar, back to start/i }));
    await user.click(screen.getByRole('button', { name: /discard and go to start/i }));
    expect(screen.getByRole('heading', { name: /classify a variant/i })).toBeInTheDocument();
  });

  it('opens the header menu, and Escape closes it and returns the focus', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^start$/i }));
    const menu = screen.getByRole('button', { name: /^menu$/i });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(menu.getAttribute('aria-controls')!)).toHaveClass('is-open');
    await user.keyboard('{Escape}');
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(menu).toHaveFocus();
  });

  it('says what saving and the recovery copy do', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^start$/i }));
    await user.click(screen.getByText('About saving'));
    expect(screen.getByText(/save downloads a file to your computer/i)).toBeInTheDocument();
    expect(screen.getByText(/whole case inside this browser, only on this device/i)).toBeInTheDocument();
    expect(localStorage.getItem('classivar-recovery')).toBeNull();
  });

  it('keeps recovery explicit and discards redo after a new edit', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await user.click(await screen.findByRole('button', { name: /^start$/i }));
    const input = () => screen.getByLabelText(/variant coordinate/i);
    await user.type(input(), 'CA024770');
    expect(localStorage.getItem('classivar-recovery')).toBeNull();
    await user.click(screen.getByText('Undo'));
    expect(input()).toHaveValue('');
    await user.click(screen.getByText('Redo'));
    expect(input()).toHaveValue('CA024770');
    await user.click(screen.getByText('Undo'));
    await user.type(input(), 'CA024770');
    expect(screen.getByText('Redo')).toBeDisabled();
    await user.click(screen.getByText('Keep recovery copy'));
    first.unmount();
    render(<App />);
    await user.click(await screen.findByText('Restore copy'));
    expect(await screen.findByLabelText(/variant coordinate/i)).toHaveValue('CA024770');
    expect(screen.getByText('Undo')).toBeDisabled();
    await user.click(screen.getByText('Delete copy'));
    expect(localStorage.getItem('classivar-recovery')).toBeNull();
  });

  it('keeps the rules an opened case was saved with in the recovery copy', async () => {
    const user = userEvent.setup();
    const older = { ...REAL_RYR1_CASE, rule_set: { id: 'acmg-amp-points', version: '0.1.0-old' } };
    localStorage.setItem('classivar-recovery', JSON.stringify(older));
    render(<App />);
    await user.click(await screen.findByText('Restore copy'));
    await user.click(await screen.findByText('Replace recovery copy'));
    const copy = JSON.parse(localStorage.getItem('classivar-recovery')!);
    expect(copy.rule_set).toEqual(older.rule_set);
  });

  it('offers the review modes in step 4 only and keeps the chosen one across undo', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('button', { name: /^start$/i });
    expect(screen.queryByRole('button', { name: /suggested|all criteria/i })).toBeNull();

    await user.type(screen.getByLabelText(/variant coordinate/i), 'CA02477');
    await user.click(screen.getByRole('button', { name: /^start$/i }));
    await user.type(screen.getByLabelText(/variant coordinate/i), '0');
    await user.click(screen.getByRole('button', { name: /undo/i }));
    expect(screen.getByLabelText(/variant coordinate/i)).toHaveValue('CA02477');
    await user.click(screen.getByRole('button', { name: /step 4: criteria/i }));
    await user.click(document.getElementById('btn-criteria-all')!);
    await user.click(document.getElementById('btn-dna-BA1')!);
    expect(document.getElementById('btn-dna-BA1')).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(document.querySelector('header.topbar')!).getByRole('button', { name: /undo/i }));
    expect(document.getElementById('btn-dna-BA1')).toHaveAttribute('aria-pressed', 'false');
    expect(document.getElementById('btn-criteria-all')).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('classivar-criteria-view')).toBe('all');
  });

  it('never presents a missing review plan as completed work', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /^start$/i }));
    await user.click(screen.getByRole('button', { name: /step 4: criteria/i }));
    await user.click(screen.getByRole('button', { name: 'Suggested' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/suggestions are unavailable/i);
    expect(screen.queryByText(/no unresolved questions remain/i)).toBeNull();
  });

  it('shows UNVERIFIED rule status on start screen and has no auto-counted criteria', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('UNVERIFIED rules v0.19.0-draft')).toBeInTheDocument();
    expect(within(document.querySelector('header.topbar')!).getByText('UNVERIFIED rules v0.19.0-draft')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /classify a variant/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/variant coordinate/i), REAL_RYR1_CASE.variant);
    await user.click(screen.getByRole('button', { name: /^start$/i }));

    expect(screen.getByRole('heading', { name: /which variant are you reviewing/i })).toBeInTheDocument();
    expect(within(document.querySelector('header.topbar')!).queryByText('UNVERIFIED rules v0.19.0-draft')).toBeNull();
    expect(within(document.querySelector('header.topbar')!).getByRole('button', { name: /undo/i })).toBeInTheDocument();
    expect(screen.getAllByText('UNVERIFIED rules v0.19.0-draft').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('No class yet').length).toBeGreaterThanOrEqual(2);
  });

  it('enforces PVS1 gene-level and guide answers before applying', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('button', { name: /^start$/i });
    await user.click(screen.getByRole('button', { name: /^start$/i }));

    await user.click(screen.getByRole('button', { name: /step 4: criteria/i }));
    await user.click(screen.getByRole('button', { name: /^all criteria$/i }));
    const pvs1Row = document.getElementById('crit-row-PVS1')!;
    expect(pvs1Row).toBeTruthy();

    await user.click(document.getElementById('btn-review-PVS1')!);
    await user.click(document.getElementById('btn-apply-PVS1')!);
    expect(await screen.findByText(/requires a gene-level answer/i)).toBeInTheDocument();

    await user.selectOptions(document.getElementById('gene-level-PVS1')!, 'lof_established');
    await user.click(document.getElementById('btn-apply-PVS1')!);
    expect(await screen.findByText(/requires a guide situation answer/i)).toBeInTheDocument();

    await user.selectOptions(document.getElementById('guide-PVS1')!, 'nmd_predicted');
    await user.type(document.getElementById('reason-PVS1')!, 'Canonical splice site');
    await user.click(document.getElementById('btn-apply-PVS1')!);

    await waitFor(() => {
      expect(screen.getAllByText('Likely pathogenic').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText('Reason: Canonical splice site')).toBeInTheDocument();
  });

  it('shows withheld state on PM2 + BA1 conflict and never invents a class', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('button', { name: /^start$/i });
    await user.click(screen.getByRole('button', { name: /^start$/i }));
    await user.click(screen.getByRole('button', { name: /step 4: criteria/i }));

    await user.click(document.getElementById('btn-review-BA1')!);
    await user.click(document.getElementById('btn-apply-BA1')!);
    await user.click(document.getElementById('btn-review-PM2')!);
    await user.click(document.getElementById('btn-apply-PM2')!);

    expect((await screen.findAllByText('Class withheld')).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/PM2 and BA1 conflict/i)).toBeInTheDocument();
  });

  it('shows privacy disclosure and distinguishes lookup failure from empty results', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network down')));

    render(<App />);
    await screen.findByRole('button', { name: /^start$/i });
    expect(screen.getAllByText(/privacy notice/i)).toHaveLength(1);
    await user.type(screen.getByLabelText(/variant coordinate/i), '19-38500636-C-T');
    await user.click(screen.getByRole('button', { name: /^start$/i }));

    expect(screen.queryByText(/privacy notice/i)).toBeNull();
    await user.click(document.getElementById('btn-lookup-registry')!);
    expect(await within(document.getElementById('lookup-card-registry')!).findByText(/which genome build is this position on/i)).toBeInTheDocument();

    await user.click(document.getElementById('btn-build-GRCh38')!);
    await user.click(document.getElementById('btn-lookup-registry')!);

    expect(
      await screen.findByText(/lookup failed — results could not be retrieved/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^retry$/i })).toBeInTheDocument();
    expect(screen.queryByText(/no matching allele/i)).not.toBeInTheDocument();
  });

  it('opens the real published RYR1 case and preserves condition separation on Result step', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('button', { name: /^start$/i });

    const fileInput = document.getElementById('case-file-input') as HTMLInputElement;
    const jsonFile = new File([JSON.stringify(REAL_RYR1_CASE)], 'ryr1.classivar.json', {
      type: 'application/json',
    });
    await user.upload(fileInput, jsonFile);

    expect(await screen.findByText(/Opened ryr1\.classivar\.json/i)).toBeInTheDocument();
    expect(screen.getAllByText('Pathogenic').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /step 5: result/i }));
    expect(
      await screen.findByText(/Different condition \(MONDO IDs differ\)/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Shared criteria/)).toHaveLength(1);
    await user.selectOptions(screen.getByLabelText('Simulate PS4'), 'remove');
    expect(screen.getByText(/Hypothetical result.*Likely pathogenic.*8 points/)).toBeInTheDocument();
    expect(screen.getByText('Undo')).toBeDisabled();
    expect(screen.getByText(/Same condition\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^column$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^track$/i }));
    expect(screen.getByText(/Total \+12 points\./i)).toBeInTheDocument();
  });

  it('keeps prior case and assessment intact when assess throws on an edit', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('button', { name: /^start$/i });
    await user.click(screen.getByRole('button', { name: /^start$/i }));
    await user.click(screen.getByRole('button', { name: /step 4: criteria/i }));

    vi.mocked(assess).mockImplementationOnce(() => {
      throw new Error('Engine rejected invalid combination.');
    });

    await user.click(document.getElementById('btn-review-PM2')!);
    await user.click(document.getElementById('btn-apply-PM2')!);

    expect(
      (await screen.findAllByText(/Engine rejected invalid combination\./i)).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('No class yet').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/0 of 8 reviewed · 0 counted/i)).toBeInTheDocument();
  });

  it('shows No class yet when empty assessment includes reasons from WASM engine', async () => {
    const user = userEvent.setup();
    vi.mocked(assess).mockReturnValueOnce({
      status: 'UNVERIFIED rules v0.19.0-draft',
      points: 0,
      classification: null,
      reasons: ['No counted criteria applied yet.'],
      items: [],
      warnings: [],
      classMinPoints: BUILTIN_CLASS_MIN_POINTS,
    });
    vi.mocked(assess).mockReturnValueOnce({
      status: 'UNVERIFIED rules v0.19.0-draft',
      points: 0,
      classification: null,
      reasons: ['No counted criteria applied yet.'],
      items: [],
      warnings: [],
      classMinPoints: BUILTIN_CLASS_MIN_POINTS,
    });

    render(<App />);
    await screen.findByRole('button', { name: /^start$/i });
    await user.click(screen.getByRole('button', { name: /^start$/i }));

    expect(screen.getAllByText('No class yet').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('Class withheld')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /step 5: result/i }));
    expect(screen.getAllByText('No class yet').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('Class withheld')).not.toBeInTheDocument();
  });

  it('opens an older case with strengths above current caps via carry-forward and reports adjustments', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('button', { name: /^start$/i });

    const oldCase: CaseFile = {
      ...REAL_RYR1_CASE,
      today: [
        { code: 'PP3', strength: 'very_strong' },
        { code: 'PM2', strength: 'moderate' },
      ],
    };
    const fileInput = document.getElementById('case-file-input') as HTMLInputElement;
    await user.upload(
      fileInput,
      new File([JSON.stringify(oldCase)], 'legacy.classivar.json', { type: 'application/json' }),
    );

    expect(await screen.findByText(/Opened legacy\.classivar\.json/i)).toBeInTheDocument();
    expect(screen.getByText(/PP3 lowered to Strong/i)).toBeInTheDocument();
    expect(screen.getByText(/PM2 lowered to Supporting/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /step 5: result/i })).toBeInTheDocument();
  });
});
