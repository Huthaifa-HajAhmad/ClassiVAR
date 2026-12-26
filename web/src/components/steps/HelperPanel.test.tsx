import { engineBytes } from '../../test-fixtures/engineBytes';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import initWasm from '../../pkg/classivar_wasm.js';
import { resetCustomRules, rulesBundle, type HelperTables } from '../../reviewEngine';
import type { HelperActions } from './HelperLocusForms';
import { HelperPanel } from './HelperPanel';

function makeActions(): HelperActions {
  return {
    rivalsFor: () => [],
    isKept: () => false,
    appliedStrength: () => undefined,
    onApply: vi.fn(),
    onReplace: vi.fn(),
    onKeep: vi.fn(),
    onReconsider: vi.fn(),
    onChooseTool: vi.fn(),
  };
}

function renderHelper(
  stepId: string,
  helperKey: string | null,
  tables: HelperTables,
  defaultInheritance: 'unknown' | 'autosomal_dominant' | 'autosomal_recessive' = 'unknown',
) {
  return render(
    <HelperPanel
      stepId={stepId}
      helperKey={helperKey}
      tables={tables}
      defaultInheritance={defaultInheritance}
      ba1Exception={false}
      review={{ decisions: {}, facts: {}, prediction_tool: 'revel' }}
      found={{ population: [], predictors: [], 'variant-type': [] }}
      actions={makeActions()}
    />,
  );
}

describe('HelperPanel validation and card styling (real WASM)', () => {
  let tables: HelperTables;

  beforeAll(async () => {
    await initWasm({ module_or_path: await engineBytes() });
    tables = rulesBundle().helpers;
  });

  beforeEach(() => {
    resetCustomRules();
  });

  it('uses cv-card class on the helper panel section', () => {
    renderHelper('population', 'population', tables);
    const section = screen.getByRole('region', { name: /population frequency helper/i });
    expect(section).toHaveClass('cv-card');
    expect(section).not.toHaveClass('card');
  });

  it('renders locus helper when a custom step specifies helper = "locus"', () => {
    renderHelper('custom-locus-step', 'locus', tables);
    expect(screen.getByRole('region', { name: /locus evidence helper/i })).toBeInTheDocument();
    expect(document.getElementById('helper-locus-yield')).toBeInTheDocument();
  });

  describe('De novo helper', () => {
    it('rejects fractional, negative, scientific, and overflowing counts without offering a reading or crashing', () => {
      const firstRow = tables.deNovo!.phenotypes[0]!;
      renderHelper('de-novo', 'de-novo', tables);
      const input = document.getElementById(`helper-dn-conf-${firstRow.id}`)!;

      for (const bad of ['1.5', '-1', '1e2', '4294967296']) {
        fireEvent.change(input, { target: { value: bad } });
        expect(screen.getByRole('alert')).toHaveTextContent(/whole number/i);
        expect(document.getElementById('btn-helper-dn-ps2')).not.toBeInTheDocument();
        expect(document.getElementById('btn-helper-dn-pm6')).not.toBeInTheDocument();
      }

      fireEvent.change(input, { target: { value: '2' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(document.getElementById('btn-helper-dn-ps2')).toBeInTheDocument();
    });
  });

  describe('PM3 helper', () => {
    it('rejects fractional, negative, and overflowing counts without offering a reading or crashing', () => {
      const firstRow = tables.pm3!.rows[0]!;
      renderHelper('other-allele', 'pm3', tables);
      const input = document.getElementById(`helper-pm3-${firstRow.id}`)!;

      for (const bad of ['2.5', '-2', '4294967296']) {
        fireEvent.change(input, { target: { value: bad } });
        expect(screen.getByRole('alert')).toHaveTextContent(/whole number/i);
        expect(document.getElementById('btn-helper-pm3-apply')).not.toBeInTheDocument();
      }

      fireEvent.change(input, { target: { value: '4' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(document.getElementById('btn-helper-pm3-apply')).toBeInTheDocument();
    });
  });

  describe('Locus (PP1/PP4) helper', () => {
    it('rejects invalid variants on allele, yield percent, and segregation counts without silent coercion or crash', () => {
      const firstKind = tables.locusEvidence!.segregation[0]!;
      renderHelper('case-data', null, tables);
      const yieldInput = document.getElementById('helper-locus-yield')!;
      const variantsInput = document.getElementById('helper-locus-variants')!;
      const segInput = document.getElementById(`helper-seg-${firstKind.id}`)!;

      fireEvent.click(screen.getByLabelText(/more than one gene can cause this phenotype/i));
      fireEvent.change(yieldInput, { target: { value: '80' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(document.getElementById('btn-helper-locus-pp4-1')).toBeInTheDocument();

      for (const bad of ['0', '-1', '1.5', '4294967296']) {
        fireEvent.change(variantsInput, { target: { value: bad } });
        expect(screen.getByRole('alert')).toHaveTextContent(/whole number/i);
        expect(document.getElementById('btn-helper-locus-pp4-1')).not.toBeInTheDocument();
      }
      fireEvent.change(variantsInput, { target: { value: '1' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      for (const badYield of ['-1', '101']) {
        fireEvent.change(yieldInput, { target: { value: badYield } });
        expect(screen.getByRole('alert')).toHaveTextContent(/0 and 100/i);
        expect(document.getElementById('btn-helper-locus-pp4-1')).not.toBeInTheDocument();
      }
      fireEvent.change(yieldInput, { target: { value: '80' } });

      for (const badSeg of ['1.5', '-1', '4294967296']) {
        fireEvent.change(segInput, { target: { value: badSeg } });
        expect(screen.getByRole('alert')).toHaveTextContent(/whole number/i);
        expect(document.getElementById('btn-helper-locus-pp4-1')).not.toBeInTheDocument();
      }
    });
  });

  describe('Family evidence in the locus helper', () => {
    const typeFamilyCount = () => {
      const kind = tables.locusEvidence!.segregation[0]!;
      renderHelper('case-data', null, tables);
      fireEvent.change(document.getElementById(`helper-seg-${kind.id}`)!, { target: { value: '4' } });
    };

    it('counts PP1 only after the curator says that other genes can cause the phenotype', () => {
      typeFamilyCount();
      expect(screen.getByText(/tick the box above only if/i)).toBeInTheDocument();
      expect(document.querySelector('[id^="btn-helper-locus-pp"]')).toBeNull();
      fireEvent.click(screen.getByLabelText(/more than one gene can cause this phenotype/i));
      expect(screen.queryByText(/tick the box above only if/i)).not.toBeInTheDocument();
      expect(document.getElementById('btn-helper-locus-pp1-0')).toBeInTheDocument();
    });

    it('refuses family counts when several variants lie on one allele', () => {
      typeFamilyCount();
      fireEvent.click(screen.getByLabelText(/more than one gene can cause this phenotype/i));
      fireEvent.change(document.getElementById('helper-locus-variants')!, { target: { value: '2' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/Table S1/);
      expect(document.querySelector('[id^="btn-helper-locus-pp"]')).toBeNull();
    });
  });

  describe('Population helper', () => {
    it('rejects out-of-range fractions, fractional/unsafe alleles, and invalid architecture or gene limits', () => {
      renderHelper('population', 'population', tables, 'autosomal_recessive');
      const afInput = document.getElementById('helper-pop-af')!;
      const allelesInput = document.getElementById('helper-pop-alleles')!;
      const fafInput = document.getElementById('helper-pop-faf95')!;

      fireEvent.change(afInput, { target: { value: '0.08' } });
      fireEvent.change(allelesInput, { target: { value: '10000' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(document.getElementById('btn-helper-pop-BA1')).toBeInTheDocument();

      for (const badAlleles of ['12.5', '-1', '9007199254740992']) {
        fireEvent.change(allelesInput, { target: { value: badAlleles } });
        expect(screen.getByRole('alert')).toHaveTextContent(/whole number/i);
        expect(document.getElementById('btn-helper-pop-BA1')).not.toBeInTheDocument();
      }
      fireEvent.change(allelesInput, { target: { value: '10000' } });

      for (const badAf of ['5', '-0.1']) {
        fireEvent.change(afInput, { target: { value: badAf } });
        expect(screen.getByRole('alert')).toHaveTextContent(/0 and 1/i);
        expect(document.getElementById('btn-helper-pop-BA1')).not.toBeInTheDocument();
      }
      fireEvent.change(afInput, { target: { value: '0.08' } });

      fireEvent.change(fafInput, { target: { value: '1.5' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/0 and 1/i);
      expect(document.getElementById('btn-helper-pop-BA1')).not.toBeInTheDocument();
      fireEvent.change(fafInput, { target: { value: '' } });

      const prevInput = screen.getByLabelText(/disease prevalence/i);
      fireEvent.change(prevInput, { target: { value: 'abc' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/prevalence/i);
      expect(document.getElementById('btn-helper-pop-BA1')).not.toBeInTheDocument();
      fireEvent.change(prevInput, { target: { value: '1e999' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/finite number/i);
      expect(document.getElementById('btn-helper-pop-BA1')).not.toBeInTheDocument();
      fireEvent.change(prevInput, { target: { value: '0' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/above 0/i);
      expect(document.getElementById('btn-helper-pop-BA1')).not.toBeInTheDocument();
      fireEvent.change(prevInput, { target: { value: '' } });

      const geneBs1 = screen.getByLabelText(/gene-specific bs1 limit/i);
      fireEvent.change(geneBs1, { target: { value: '2' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/bs1/i);
      expect(document.getElementById('btn-helper-pop-BA1')).not.toBeInTheDocument();
      fireEvent.change(geneBs1, { target: { value: '0' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/above 0/i);
      fireEvent.change(geneBs1, { target: { value: '' } });

      const geneBa1 = screen.getByLabelText(/gene-specific ba1 limit/i);
      fireEvent.change(geneBa1, { target: { value: '0' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/above 0/i);
      fireEvent.change(geneBa1, { target: { value: '' } });

      const genePm2 = screen.getByLabelText(/gene-specific pm2 limit/i);
      fireEvent.change(genePm2, { target: { value: '-0.01' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/0 and 1/i);
      fireEvent.change(genePm2, { target: { value: '0' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(document.getElementById('btn-helper-pop-BA1')).toBeInTheDocument();
    });
  });

  describe('Predictor helper', () => {
    it('shows actionable error for non-finite and out-of-range scores without offering a reading', () => {
      renderHelper('predictors', 'predictor', tables);
      const scoreInput = document.getElementById('helper-predictor-score')!;

      fireEvent.change(scoreInput, { target: { value: '-0.1' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/0 and 1/i);
      expect(document.getElementById('btn-helper-predictor-apply')).not.toBeInTheDocument();

      fireEvent.change(scoreInput, { target: { value: '1.5' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/0 and 1/i);
      expect(document.getElementById('btn-helper-predictor-apply')).not.toBeInTheDocument();

      fireEvent.change(scoreInput, { target: { value: '0.95' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(document.getElementById('btn-helper-predictor-apply')).toBeInTheDocument();
    });
  });

  describe('Functional helper', () => {
    it('rejects fractional, negative, and overflowing control counts without reading or crash', () => {
      renderHelper('functional', 'functional', tables);
      const pathInput = screen.getByLabelText(/pathogenic validation controls/i);
      const benInput = screen.getByLabelText(/benign validation controls/i);

      fireEvent.change(pathInput, { target: { value: '6' } });
      fireEvent.change(benInput, { target: { value: '5' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(document.getElementById('btn-helper-functional-apply')).toBeInTheDocument();

      for (const bad of ['6.5', '-1', '4294967296']) {
        fireEvent.change(pathInput, { target: { value: bad } });
        expect(screen.getByRole('alert')).toHaveTextContent(/whole number/i);
        expect(document.getElementById('btn-helper-functional-apply')).not.toBeInTheDocument();
      }
    });

    it('rejects negative and non-finite OddsPath values while allowing valid indeterminate values', async () => {
      const user = userEvent.setup();
      renderHelper('functional', 'functional', tables);
      await user.click(document.getElementById('btn-func-oddspath')!);
      const oddspathInput = document.getElementById('helper-oddspath')!;

      fireEvent.change(oddspathInput, { target: { value: '-1' } });
      expect(screen.getByRole('alert')).toHaveTextContent(/0 or greater/i);
      expect(document.getElementById('btn-helper-functional-apply')).not.toBeInTheDocument();

      fireEvent.change(oddspathInput, { target: { value: '1.0' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(document.getElementById('btn-helper-functional-apply')).not.toBeInTheDocument();

      fireEvent.change(oddspathInput, { target: { value: '500' } });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(document.getElementById('btn-helper-functional-apply')).toBeInTheDocument();
    });
  });
});
