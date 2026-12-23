import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLookupCache, performLookup } from '../../lib/api';
import initWasm, {
  assess_case_json,
  criteria_json,
  new_case_json,
} from '../../pkg/classivar_wasm.js';
import {
  resetCustomRules,
  setCustomRulesForCase,
  validateCustomRules,
} from '../../reviewEngine';
import type { Assessment, CaseFile, Criterion } from '../../lib/types';
import { CriteriaStep } from './CriteriaStep';

function wasmNewCase(): CaseFile {
  return JSON.parse(new_case_json('2026-12-21')) as CaseFile;
}

function wasmCriteria(): Criterion[] {
  return JSON.parse(criteria_json()) as Criterion[];
}

function wasmAssess(file: CaseFile): Assessment {
  return JSON.parse(assess_case_json(JSON.stringify(file))) as Assessment;
}

function Harness({
  initial,
  onCaseChange,
}: {
  initial: CaseFile;
  onCaseChange?: (next: CaseFile) => void;
}) {
  const [caseFile, setCaseFile] = useState(initial);
  const assessment = wasmAssess(caseFile);
  return (
    <CriteriaStep
      caseFile={caseFile}
      criteriaList={wasmCriteria()}
      assessment={assessment}
      onTryChange={(next) => {
        try {
          wasmAssess(next);
          setCaseFile(next);
          onCaseChange?.(next);
          return null;
        } catch (err) {
          return err instanceof Error ? err.message : String(err);
        }
      }}
      onGoTo={vi.fn()}
    />
  );
}

async function loadWasmBytes(): Promise<Uint8Array> {
  const fsMod: string = 'node:' + 'fs/promises';
  const pathMod: string = 'node:' + 'path';
  const procMod: string = 'node:' + 'process';
  const { readFile } = (await import(/* @vite-ignore */ fsMod)) as {
    readFile: (path: string) => Promise<Uint8Array>;
  };
  const { resolve } = (await import(/* @vite-ignore */ pathMod)) as {
    resolve: (...parts: string[]) => string;
  };
  const proc = (await import(/* @vite-ignore */ procMod)) as { cwd: () => string };
  return readFile(resolve(proc.cwd(), 'src/pkg/classivar_wasm_bg.wasm'));
}

async function readBuiltinToml(): Promise<string> {
  const fsMod: string = 'node:' + 'fs/promises';
  const pathMod: string = 'node:' + 'path';
  const procMod: string = 'node:' + 'process';
  const { readFile } = (await import(/* @vite-ignore */ fsMod)) as {
    readFile: (path: string, enc: string) => Promise<string>;
  };
  const { resolve } = (await import(/* @vite-ignore */ pathMod)) as {
    resolve: (...parts: string[]) => string;
  };
  const proc = (await import(/* @vite-ignore */ procMod)) as { cwd: () => string };
  return readFile(resolve(proc.cwd(), '../rules/acmg-amp-points.toml'), 'utf8');
}

describe('CriteriaStep (real WASM Phase 5)', () => {
  beforeAll(async () => {
    await initWasm({ module_or_path: await loadWasmBytes() });
  });

  beforeEach(() => {
    resetCustomRules();
    clearLookupCache();
    vi.restoreAllMocks();
  });

  it('switches between Guided, Suggested and All criteria without network calls or losing state', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<Harness initial={wasmNewCase()} />);

    expect(screen.getByRole('button', { name: /^guided$/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { name: /population data/i })).toBeInTheDocument();

    await user.click(document.getElementById('btn-defer-BA1')!);
    expect(screen.getByText(/Deferred · still open/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /answer optional variant context/i }));
    await user.click(screen.getByRole('button', { name: /predicted consequence.*missense/i }));

    await user.click(screen.getByRole('button', { name: /^suggested$/i }));
    const suggestedItems = screen.getAllByTestId('suggested-step-card');
    expect(suggestedItems.length).toBeGreaterThanOrEqual(3);
    expect(within(suggestedItems[0]!).getByText(/variant type/i)).toBeInTheDocument();
    expect(within(suggestedItems[0]!).getByText(/Consequence: Missense/i)).toBeInTheDocument();
    expect(within(suggestedItems[2]!).getByText(/^Population$/i)).toBeInTheDocument();
    expect(within(suggestedItems[2]!).getByText(/Deferred: BA1/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^all criteria$/i }));
    expect(screen.getByText(/Deferred · still open/i)).toBeInTheDocument();
    expect(screen.getByText(/1 of 26 reviewed, 1 deferred/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('retains an unfinished evidence note across views without applying it', async () => {
    const user = userEvent.setup();
    const onCaseChange = vi.fn();
    render(<Harness initial={wasmNewCase()} onCaseChange={onCaseChange} />);
    await user.click(document.getElementById('btn-review-PM2')!);
    await user.type(document.getElementById('reason-PM2')!, 'Check coverage');
    await user.click(document.getElementById('btn-criteria-suggested')!);
    await user.click(document.getElementById('btn-criteria-all')!);
    expect(document.getElementById('reason-PM2')).toHaveValue('Check coverage');
    expect(onCaseChange).not.toHaveBeenCalled();
  });

  it('counts progress from assessment.items rather than today.length for discouraged criteria', () => {
    const initial: CaseFile = {
      ...wasmNewCase(),
      today: [{ code: 'PP5', strength: 'supporting' }],
    };
    render(<Harness initial={initial} />);
    expect(screen.getByText(/0 counted — not confidence in a class/i)).toBeInTheDocument();
  });

  it('uses Rust population helper and preserves Replace, Keep and Reconsider choices', async () => {
    const user = userEvent.setup();
    const initial: CaseFile = {
      ...wasmNewCase(),
      today: [{ code: 'PM2', strength: 'supporting' }],
    };
    render(<Harness initial={initial} />);

    await user.type(screen.getByLabelText(/highest continental allele frequency/i), '0.08');
    await user.type(screen.getByLabelText(/observed alleles/i), '10000');

    expect(await screen.findByText(/PM2 is applied and cannot be used with BA1/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^keep pm2/i }));
    expect(screen.getByText(/You kept PM2; BA1 Stand-alone is not applied/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /show the ba1 proposal again/i }));
    await user.click(screen.getByRole('button', { name: /replace pm2 with ba1 stand-alone/i }));

    const ba1Row = document.getElementById('crit-row-BA1')!;
    expect(within(ba1Row).getByText(/Applied · Stand-alone/i)).toBeInTheDocument();
    const pm2Row = document.getElementById('crit-row-PM2')!;
    expect(within(pm2Row).queryByText(/^Applied ·/i)).not.toBeInTheDocument();
    expect(within(pm2Row).getByText(/Cannot be used with applied BA1/i)).toBeInTheDocument();
  });

  it('uses Rust predictor, functional, locus, BS4, de novo and PM3 helpers', async () => {
    const user = userEvent.setup();
    render(<Harness initial={wasmNewCase()} />);

    await user.click(document.getElementById('btn-group-predictors')!);
    await user.selectOptions(screen.getByLabelText(/prediction tool/i), 'revel');
    await user.type(screen.getByLabelText(/predictor score/i), '0.95');
    expect(await screen.findByRole('button', { name: /apply pp3 strong/i })).toBeInTheDocument();

    await user.click(document.getElementById('btn-group-functional')!);
    await user.click(document.getElementById('btn-func-oddspath')!);
    await user.type(document.getElementById('helper-oddspath')!, '500');
    expect(await screen.findByRole('button', { name: /apply ps3 very strong/i })).toBeInTheDocument();

    await user.click(document.getElementById('btn-group-segregation')!);
    expect(screen.getByLabelText(/BS4 non-segregation situation/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/PP4 diagnostic yield percent/i)).toBeInTheDocument();

    await user.click(document.getElementById('btn-group-de-novo')!);
    expect(document.getElementById('helper-dn-recessive')).toBeInTheDocument();

    await user.click(document.getElementById('btn-group-other-allele')!);
    expect(screen.getByText(/PM3 allelic evidence helper/i)).toBeInTheDocument();
  });

  it('shows rule mismatch warning and set-aside review entries from another rule set', () => {
    const initial: CaseFile = {
      ...wasmNewCase(),
      rule_set: { id: 'acmg-amp-points', version: '0.1.0-old' },
      review: {
        decisions: { OLD_CRITERION: 'deferred' },
        facts: { old_fact: 'yes' },
      },
    };
    render(<Harness initial={initial} />);
    expect(screen.getByText(/saved with rules acmg-amp-points v0\.1\.0-old/i)).toBeInTheDocument();
    expect(screen.getByText(/OLD_CRITERION/)).toBeInTheDocument();
    expect(screen.getByText(/old_fact/)).toBeInTheDocument();
  });

  it('checks PVS1 guide + gene-level strength via Rust engine without TS math', async () => {
    const user = userEvent.setup();
    render(<Harness initial={wasmNewCase()} />);

    await user.click(document.getElementById('btn-group-variant-type')!);
    await user.click(document.getElementById('btn-review-PVS1')!);
    await user.selectOptions(document.getElementById('gene-level-PVS1')!, 'lower_one');
    await user.selectOptions(document.getElementById('guide-PVS1')!, 'nmd');
    expect(await screen.findByText(/Engine strength: Strong/i)).toBeInTheDocument();
  });

  it('validates current case before activating custom rules and updates rule_set via onTryChange', async () => {
    const user = userEvent.setup();
    const builtin = await readBuiltinToml();
    const custom = builtin.replace('version = "0.15.1-draft"', 'version = "9.9.9-custom"');
    const badCase: CaseFile = {
      ...wasmNewCase(),
      today: [{ code: 'PM2', strength: 'moderate' }],
    };
    expect(() => setCustomRulesForCase(custom, null, badCase)).toThrow();
    expect(() => validateCustomRules('[broken')).toThrow();

    const changed = vi.fn();
    render(<Harness initial={wasmNewCase()} onCaseChange={changed} />);
    await user.click(document.getElementById('btn-toggle-custom-rules')!);
    const fileInput = document.getElementById('custom-rules-file') as HTMLInputElement;
    await user.upload(fileInput, new File([custom], 'custom.toml', { type: 'text/plain' }));
    await user.click(document.getElementById('btn-load-custom-rules')!);

    expect(await screen.findByText(/Loaded custom rules: acmg-amp-points v9\.9\.9-custom/i)).toBeInTheDocument();
    expect(changed).toHaveBeenCalledWith(
      expect.objectContaining({ rule_set: { id: 'acmg-amp-points', version: '9.9.9-custom' } }),
    );
  });

  it('shows prefetched reference findings on Guided and Suggested views with zero network calls or automatic points', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        const provider = url.split('/').pop() ?? '';
        const data =
          provider === 'gnomad'
            ? [
                { title: 'gnomAD v4.1 exomes', detail: '1 of 1461264 alleles (AF 6.843e-7), 0 homozygotes' },
                { title: 'REVEL (gnomAD v4.1)', detail: 'Computational prediction · score 0.828' },
              ]
            : provider === 'protvar'
              ? [{ title: 'AlphaMissense (ProtVar)', detail: 'CUX2 O14529 (Tyr93His): 0.8583 (PATHOGENIC)' }]
              : [{ title: 'REVEL (Ensembl VEP)', detail: 'CUX2 NM_015267.4: score 0.828' }];
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, source: provider, fetched_on: '2026-12-22', data }),
        };
      }),
    );

    const grch38 = 'NC_000012.12:g.111263815T>C';
    await performLookup('gnomad', grch38);
    await performLookup('protvar', grch38);
    await performLookup('vep', grch38);
    const fetchSpy = vi.mocked(globalThis.fetch);
    fetchSpy.mockClear();

    render(
      <Harness
        initial={{
          ...wasmNewCase(),
          gene: 'CUX2',
          identity: {
            allele_id: 'CA243579040',
            grch38,
            grch37: null,
            mane_select: 'NM_015267.4:c.277T>C',
            coding: [],
            protein: 'NP_056082.2:p.Tyr93His',
            gene: 'CUX2',
            clinvar_variation: null,
            dbsnp: null,
            checked_with: 'ClinGen Allele Registry',
            checked_on: '2026-12-22',
          },
        }}
      />,
    );

    expect(screen.getByText(/Retrieved reference \(not auto-counted\)/i)).toBeInTheDocument();
    expect(screen.getByText(/1 of 1461264 alleles/i)).toBeInTheDocument();
    expect(screen.getByText('gnomAD v4.1 exomes')).toBeInTheDocument();
    expect(screen.queryByText(/^gnomAD v4\.1$/)).toBeNull();
    await user.click(document.getElementById('btn-group-predictors')!);
    expect(screen.getByText(/0\.8583 \(PATHOGENIC\)/i)).toBeInTheDocument();
    await user.click(document.getElementById('btn-criteria-suggested')!);
    expect(screen.getByText(/Retrieved reference \(not auto-counted\)/i)).toBeInTheDocument();
    expect(screen.getByText(/0 counted — not confidence in a class/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
