import { engineBytes } from '../../test-fixtures/engineBytes';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { PopulationCounts } from '../../generated/lookup';
import type { CachedFinding } from '../../lib/prefetch';
import initWasm from '../../pkg/classivar_wasm.js';
import { rulesBundle, type HelperTables } from '../../reviewEngine';
import { HelperPanel } from './HelperPanel';

// RYR1 19-38500636-C-T in gnomAD v4.1, as the lookup service sends it.
const RYR1_GROUPS: PopulationCounts = {
  groups: [
    { id: 'nfe', observed: 0, tested: 1180010 },
    { id: 'afr', observed: 1, tested: 75032 },
    { id: 'fin', observed: 0, tested: 63916 },
  ],
  filtering_frequency: null,
  filtering_group: null,
  quality_warnings: [],
  hemizygotes: null,
};

function finding(patch: Partial<CachedFinding>): CachedFinding {
  return {
    endpoint: 'gnomad',
    source: 'gnomAD v4.1',
    fetchedOn: '2026-12-25',
    title: 'gnomAD v4.1 exomes and genomes together',
    detail: '',
    measure: { kind: 'frequency', value: 6.2e-7 },
    pmids: [],
    ...patch,
  };
}

const box = (id: string) => document.getElementById(id) as HTMLInputElement;

describe('Values found by a lookup', () => {
  let tables: HelperTables;
  const onApply = vi.fn();

  beforeAll(async () => {
    await initWasm({ module_or_path: await engineBytes() });
    tables = rulesBundle().helpers;
  });

  function Panel({ helperKey, findings }: { helperKey: 'population' | 'predictor'; findings: CachedFinding[] }) {
    const [tool, setTool] = useState<string>();
    return (
      <HelperPanel
        stepId={helperKey}
        helperKey={helperKey}
        tables={tables}
        defaultInheritance={null}
        ba1Exception={false}
        review={{ decisions: {}, facts: {}, ...(tool ? { prediction_tool: tool } : {}) }}
        found={{ population: findings, predictors: findings, 'variant-type': [] }}
        actions={{ rivalsFor: () => [], isKept: () => false, appliedStrength: () => undefined, onApply, onReplace: vi.fn(), onKeep: vi.fn(), onReconsider: vi.fn(), onChooseTool: setTool }}
      />
    );
  }

  function show(helperKey: 'population' | 'predictor', findings: CachedFinding[]) {
    onApply.mockClear();
    render(<Panel helperKey={helperKey} findings={findings} />);
  }

  function chooseTool(id: string) {
    fireEvent.change(screen.getByLabelText('Prediction tool'), { target: { value: id } });
    fireEvent.click(screen.getByRole('button', { name: 'Use this tool' }));
  }

  it('copies the highest continental group, never the overall frequency, and applies nothing', () => {
    show('population', [finding({ population: RYR1_GROUPS })]);
    expect(box('helper-pop-af').value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: /copy these values/i }));
    expect(Number(box('helper-pop-af').value)).toBe(1 / 75032);
    expect(box('helper-pop-alleles').value).toBe('75032');
    expect(box('helper-pop-faf95').value).toBe('');
    expect(screen.getByText(/is not above 0.05/)).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('names the source in the reason until the curator changes a number', () => {
    const groups = [{ id: 'afr', observed: 6000, tested: 75032 }];
    show('population', [finding({ population: { ...RYR1_GROUPS, groups } })]);
    fireEvent.click(screen.getByRole('button', { name: /copy these values/i }));
    fireEvent.click(screen.getByRole('button', { name: /apply BA1/i }));
    expect(onApply.mock.lastCall?.[2]).toMatch(/gnomAD v4.1 exomes and genomes together, read 2026-12-25, highest group African/);
    fireEvent.change(box('helper-pop-af'), { target: { value: '0.07' } });
    fireEvent.click(screen.getByRole('button', { name: /apply BA1/i }));
    expect(onApply.mock.lastCall?.[2]).not.toMatch(/gnomAD/);
  });

  it('shows who carries an X or Y variant on the only copy, and applies nothing', () => {
    const hemizygotes = { total: 5488, groups: [{ id: 'afr', count: 4812 }, { id: 'nfe', count: 676 }] };
    show('population', [finding({ population: { ...RYR1_GROUPS, hemizygotes } })]);
    expect(box('helper-pop-hemizygotes')).toHaveTextContent('Hemizygotes: 5,488.');
    expect(box('helper-pop-hemizygotes')).toHaveTextContent('By gnomAD group: afr 4,812, nfe 676.');
    expect(onApply).not.toHaveBeenCalled();
  });

  it.each([
    ['no group', { total: 5488, groups: [] }, 'By gnomAD group: not given.'],
    ['groups without a total', { total: null, groups: [{ id: 'afr', count: 2 }] }, 'By gnomAD group: afr 2.'],
  ])('says what gnomAD gave: %s', (_, hemizygotes, text) => {
    // Only a founder group was tested, so there is no frequency to copy. The count still shows.
    const groups = [{ id: 'asj', observed: 1, tested: 29606 }];
    show('population', [finding({ population: { ...RYR1_GROUPS, groups, hemizygotes } })]);
    expect(box('helper-pop-hemizygotes')).toHaveTextContent(text);
  });

  it('never writes a missing hemizygote count as 0, and shows none where people have two copies', () => {
    const missing = { ...RYR1_GROUPS, hemizygotes: { total: null, groups: [] } };
    const { unmount } = render(<Panel helperKey="population" findings={[finding({ population: missing })]} />);
    expect(box('helper-pop-hemizygotes')).toHaveTextContent(/not given by gnomAD.*does not mean 0/);
    unmount();
    const zero = { ...RYR1_GROUPS, hemizygotes: { total: 0, groups: [] } };
    const second = render(<Panel helperKey="population" findings={[finding({ population: zero })]} />);
    expect(box('helper-pop-hemizygotes')).toHaveTextContent('Hemizygotes: 0.');
    expect(box('helper-pop-hemizygotes')).not.toHaveTextContent(/By gnomAD group/);
    second.unmount();
    show('population', [finding({ population: RYR1_GROUPS })]);
    expect(box('helper-pop-hemizygotes')).toBeNull();
  });

  it('says when a founder group carries the variant, a small group is higher or the record has a warning', () => {
    const groups = [
      { id: 'eas', observed: 0, tested: 40000 },
      { id: 'amr', observed: 3, tested: 1000 },
      { id: 'asj', observed: 7, tested: 29606 },
    ];
    show('population', [finding({ population: { ...RYR1_GROUPS, groups, filtering_frequency: 0.0001, filtering_group: 'nfe', quality_warnings: ['AC0'] } })]);
    expect(screen.getByText(/also seen 7 times/i)).toBeInTheDocument();
    expect(screen.getByText(/The variant is not absent/)).toBeInTheDocument();
    expect(screen.getByText(/from gnomAD's group nfe/)).toBeInTheDocument();
    expect(screen.getByText(/too few alleles for BA1: Admixed American/)).toBeInTheDocument();
    expect(screen.getByText(/quality warning: AC0/)).toBeInTheDocument();
  });

  it('refuses "Absent" when gnomAD saw copies in a group that does not count', () => {
    const groups = [{ id: 'eas', observed: 0, tested: 40000 }, { id: 'asj', observed: 7, tested: 29606 }];
    show('population', [finding({ population: { ...RYR1_GROUPS, groups } })]);
    fireEvent.click(screen.getByRole('button', { name: /copy these values/i }));
    expect(screen.queryByText(/answer that the variant is absent/)).not.toBeInTheDocument();
    fireEvent.click(box('helper-pop-absent'));
    expect(screen.queryByRole('button', { name: /apply PM2/i })).not.toBeInTheDocument();
    expect(screen.getAllByText(/lookup saw copies of this variant/)).not.toHaveLength(0);
  });

  it('refuses "Absent" when gnomAD gives only an overall frequency above 0', () => {
    show('population', [finding({})]);
    fireEvent.click(box('helper-pop-absent'));
    expect(screen.queryByRole('button', { name: /apply PM2/i })).not.toBeInTheDocument();
    expect(screen.getAllByText(/lookup saw copies of this variant/)).not.toHaveLength(0);
  });

  it('names the group of the filtering frequency in the saved reason', () => {
    show('population', [finding({ population: { ...RYR1_GROUPS, groups: [{ id: 'afr', observed: 6000, tested: 75032 }], filtering_frequency: 0.06, filtering_group: 'nfe' } })]);
    fireEvent.click(screen.getByRole('button', { name: /copy these values/i }));
    fireEvent.click(screen.getByRole('button', { name: /apply BA1/i }));
    expect(onApply.mock.lastCall?.[2]).toMatch(/highest group African[^,]*, FAF95 from group nfe/);
  });

  it('says that a variant seen only in groups that do not count is not absent', () => {
    show('population', [finding({ population: { ...RYR1_GROUPS, groups: [{ id: 'asj', observed: 1, tested: 29606 }] } })]);
    expect(screen.getByText(/no alleles in a continental group/)).toHaveTextContent(/not absent/);
  });

  it('does not claim that no allele was tested when one of two data sets saw the variant', () => {
    show('population', [finding({ measure: { kind: 'no_coverage' } }), finding({})]);
    expect(screen.getByText(/gave no count for each group/)).toBeInTheDocument();
    expect(screen.queryByText(/tested no alleles/)).not.toBeInTheDocument();
  });

  it('says once, and records a filtering frequency whose group gnomAD does not name', () => {
    const groups = [{ id: 'afr', observed: 6000, tested: 75032 }, { id: 'asj', observed: 1, tested: 29606 }];
    show('population', [finding({ population: { ...RYR1_GROUPS, groups, filtering_frequency: 0.06 } })]);
    expect(screen.getByText(/Also seen once in groups/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /copy these values/i }));
    fireEvent.click(screen.getByRole('button', { name: /apply BA1/i }));
    expect(onApply.mock.lastCall?.[2]).toMatch(/FAF95 from group not named/);
  });

  it('says that a site without coverage has nothing to copy', () => {
    show('population', [finding({ measure: { kind: 'no_coverage' } })]);
    expect(screen.getByText(/tested no alleles at this site/)).toHaveTextContent(/not the same as absent/);
  });

  it('does not name gnomAD as the source when the curator answers "Absent"', () => {
    const groups = [{ id: 'eas', observed: 0, tested: 40000 }];
    show('population', [finding({ measure: { kind: 'frequency', value: 0 }, population: { ...RYR1_GROUPS, groups } })]);
    fireEvent.click(screen.getByRole('button', { name: /copy these values/i }));
    fireEvent.click(box('helper-pop-absent'));
    fireEvent.click(screen.getByRole('button', { name: /apply PM2/i }));
    expect(onApply.mock.lastCall?.[2]).not.toMatch(/gnomAD/);
  });

  it('says why nothing can be copied when there is no count for each group', () => {
    show('population', [finding({})]);
    expect(screen.getByText(/overall frequency is not the one BA1 needs/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
  });

  it('never answers "absent" for the curator', () => {
    show('population', [finding({ measure: { kind: 'absent' } })]);
    expect(screen.getByText(/does not prove that the site was tested/)).toBeInTheDocument();
    expect(box('helper-pop-absent').checked).toBe(false);
    expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
  });

  it('offers a score only for the chosen tool, and clears it when the tool changes', () => {
    show('predictor', [
      finding({ title: 'REVEL (gnomAD v4.1)', measure: { kind: 'score', tool: 'revel', value: 0.828 } }),
      finding({ title: 'AlphaMissense', source: 'ProtVar', measure: { kind: 'score', tool: 'alphamissense', value: 0.9916 } }),
    ]);
    expect(screen.queryByText(/0\.828|0\.9916/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use this tool' })).toBeDisabled();
    expect(box('helper-predictor-score')).toBeNull();
    chooseTool('revel');
    expect(screen.getAllByRole('button', { name: /copy the found score/i })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /found score 0.828/i }));
    fireEvent.click(screen.getByRole('button', { name: /apply PP3/i }));
    expect(onApply.mock.lastCall?.[2]).toMatch(/REVEL \(gnomAD v4.1\), read 2026-12-25/);
    fireEvent.click(screen.getByRole('button', { name: 'Change tool' }));
    expect(screen.getByText(/You have already seen scores/)).toBeInTheDocument();
    chooseTool('alphamissense');
    expect(box('helper-predictor-score').value).toBe('');
    expect(screen.getByRole('button', { name: /copy the found score/i })).toHaveTextContent(/0.9916 \(AlphaMissense, ProtVar/);
    // The same number, typed for the other tool, does not come from REVEL.
    fireEvent.change(box('helper-predictor-score'), { target: { value: '0.828' } });
    fireEvent.click(screen.getByRole('button', { name: /apply PP3/i }));
    expect(onApply.mock.lastCall?.[2]).not.toMatch(/REVEL/);
    // Back at REVEL, a typed number is still the curator's own.
    fireEvent.click(screen.getByRole('button', { name: 'Change tool' }));
    chooseTool('revel');
    fireEvent.change(box('helper-predictor-score'), { target: { value: '0.828' } });
    fireEvent.click(screen.getByRole('button', { name: /apply PP3/i }));
    expect(onApply.mock.lastCall?.[2]).toMatch(/^REVEL score 0.828/);
    expect(onApply.mock.lastCall?.[2]).not.toMatch(/read 2026-12-25/);
  });
});
