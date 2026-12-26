import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import initWasm from '../../pkg/classivar_wasm.js';
import { resetCustomRules, rulesBundle, type HelperTables } from '../../reviewEngine';
import { engineBytes } from '../../test-fixtures/engineBytes';
import { DeNovoHelperForm } from './HelperCaseCountForms';
import { LocusHelperForm, NonSegregationHelperForm, type HelperActions } from './HelperLocusForms';
import { PopulationHelperForm } from './HelperPopulationForm';

let tables: HelperTables;
const byId = (id: string) => document.getElementById(id)!;
const type = (id: string, value: string) => fireEvent.change(byId(id), { target: { value } });

function actions(): HelperActions {
  return {
    rivalsFor: () => [], isKept: () => false, appliedStrength: () => undefined,
    onApply: vi.fn(), onReplace: vi.fn(), onKeep: vi.fn(), onReconsider: vi.fn(), onChooseTool: vi.fn(),
  };
}

beforeAll(async () => {
  await initWasm({ module_or_path: await engineBytes() });
  resetCustomRules();
  tables = rulesBundle().helpers;
});
beforeEach(() => vi.restoreAllMocks());

it('shows nothing for a helper that the rules do not have', () => {
  const none = { ...tables, deNovo: null, locusEvidence: null, nonSegregation: null, population: null } as unknown as HelperTables;
  const { container } = render(
    <>
      <DeNovoHelperForm tables={none} actions={actions()} />
      <LocusHelperForm tables={none} actions={actions()} />
      <NonSegregationHelperForm tables={none} actions={actions()} />
      <PopulationHelperForm tables={none} actions={actions()} defaultInheritance={null} ba1Exception={false} found={[]} />
    </>,
  );
  expect(container).toBeEmptyDOMElement();
});

it('reads de novo cases, and lowers them for a recessive disease', () => {
  const chosen = actions();
  render(<DeNovoHelperForm tables={tables} actions={chosen} />);
  const first = tables.deNovo!.phenotypes[0]!;
  expect(screen.queryByText(/^De novo score/)).toBeNull();
  type(`helper-dn-conf-${first.id}`, '0');
  expect(screen.queryByText(/^De novo score/)).toBeNull();
  type(`helper-dn-conf-${first.id}`, '1');
  type(`helper-dn-unconf-${first.id}`, '1');
  expect(screen.getByText(/^De novo score/)).toHaveTextContent(`De novo score ${first.confirmed + first.unconfirmed} → PS2`);
  expect(screen.queryByText('Lowered one level by the recessive rule.')).toBeNull();
  fireEvent.click(byId('btn-helper-dn-ps2'));
  expect(chosen.onApply).toHaveBeenCalledWith('PS2', expect.any(String), expect.stringContaining('De novo helper'));
  fireEvent.click(byId('helper-dn-recessive'));
  expect(screen.getByText('Lowered one level by the recessive rule.')).toBeInTheDocument();
});

it('waits for a yield or a family before it reads the locus, and takes one variant when the box is empty', () => {
  render(<LocusHelperForm tables={tables} actions={actions()} />);
  expect(byId('helper-locus-variants')).toHaveValue(1);
  expect(screen.queryByText(/^Segregation score/)).toBeNull();
  type('helper-locus-variants', '');
  expect(screen.queryByRole('alert')).toBeNull();
  type('helper-locus-yield', '80');
  const withEmptyBox = screen.getAllByText(/^Segregation score/)[0]!.textContent;
  type('helper-locus-variants', '1');
  expect(screen.getAllByText(/^Segregation score/)[0]).toHaveTextContent(withEmptyBox);
});

it('counts a yield of 0 % as an answer', () => {
  render(<LocusHelperForm tables={tables} actions={actions()} />);
  type('helper-locus-yield', '0');
  expect(screen.getAllByText(/^(The )?[Ss]egregation score/).length).toBeGreaterThan(0);
});

it('explains each non-segregation situation and offers BS4 only where it applies', () => {
  const chosen = actions();
  render(<NonSegregationHelperForm tables={tables} actions={chosen} />);
  const { situations } = tables.nonSegregation!;
  expect([...(byId('helper-bs4-situation') as HTMLSelectElement).options].map((o) => o.text)).toEqual([
    'Choose situation…', ...situations.map((s) => s.label),
  ]);
  const offered = situations.filter(({ id }) => {
    type('helper-bs4-situation', id);
    const button = document.getElementById('btn-helper-bs4-apply');
    expect(Boolean(button)).toBe(screen.queryByText('BS4 does not apply in this situation.') === null);
    if (button) fireEvent.click(button);
    return button;
  });
  expect(offered.length).toBeGreaterThan(0);
  expect(offered.length).toBeLessThan(situations.length);
  expect(chosen.onApply).toHaveBeenLastCalledWith('BS4', expect.any(String), `BS4 situation: ${offered.at(-1)!.id}`);
  type('helper-bs4-situation', '');
  expect(document.getElementById('btn-helper-bs4-apply')).toBeNull();
});

it('warns about a variant on the BA1 exception list, and starts from the inheritance of the case', () => {
  render(
    <PopulationHelperForm tables={tables} actions={actions()} defaultInheritance="autosomal_recessive" ba1Exception found={[]} />,
  );
  expect(screen.getByRole('note')).toHaveTextContent('Do not apply BA1.');
  expect(screen.queryByRole('link')).toBeNull();
  expect(byId('helper-pop-inheritance')).toHaveValue('autosomal_recessive');
  type('helper-pop-af', '2');
  expect(byId('helper-pop-error')).toHaveTextContent('Highest continental allele frequency');
});
