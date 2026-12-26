import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { CaseFile } from '../../lib/types';
import initWasm from '../../pkg/classivar_wasm.js';
import { resetCustomRules, rulesBundle } from '../../reviewEngine';
import { CriteriaHarness, wasmNewCase } from '../../test-fixtures/criteriaHarness';
import { builtinRules, engineBytes } from '../../test-fixtures/engineBytes';

const byId = (id: string) => document.getElementById(id)!;
const title = () => byId('page-title-criteria').textContent;
const latest = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.lastCall![0] as CaseFile;

beforeAll(async () => {
  await initWasm({ module_or_path: await engineBytes() });
});
beforeEach(() => {
  resetCustomRules();
  window.scrollTo = vi.fn();
});

function open(initial = wasmNewCase(), refusal?: string) {
  const onChange = vi.fn();
  render(<CriteriaHarness initial={initial} onCaseChange={onChange} refusal={refusal} />);
  return { user: userEvent.setup(), onChange };
}

it('gives each view its own title, tools and next action', async () => {
  const { user } = open();
  const groups = rulesBundle().path;
  expect(title()).toBe(groups[0]!.question);
  expect(byId('btn-next-group')).toHaveTextContent(`Next · ${groups[1]!.name}`);
  expect(screen.getByText(`1 of ${groups.length}`)).toBeInTheDocument();
  expect(document.getElementById('criteria-search')).toBeNull();

  await user.click(byId('btn-criteria-suggested'));
  expect(title()).toBe('Suggested review order');
  expect(byId('btn-next-result')).toBeInTheDocument();
  expect(byId('crit-row-PM2').closest('.crit-list')).toHaveStyle({ display: 'none' });
  expect(screen.getByRole('button', { name: /answer optional variant context/i })).toBeInTheDocument();

  await user.click(byId('btn-criteria-all'));
  expect(title()).toBe('All ACMG/AMP criteria');
  expect(screen.queryByRole('button', { name: /answer optional variant context/i })).toBeNull();
  await user.type(byId('criteria-search'), 'PVS1');
  expect(byId('crit-row-PVS1')).toBeInTheDocument();
  expect(document.getElementById('crit-row-PM2')).toBeNull();
});

it('walks through the groups and ends at the result', async () => {
  const { user } = open();
  const groups = rulesBundle().path;
  for (let i = 1; i < groups.length; i += 1) {
    await user.click(byId('btn-next-group'));
    expect(title()).toBe(groups[i]!.question);
  }
  expect(document.getElementById('btn-next-group')).toBeNull();
  expect(byId('btn-next-result')).toBeInTheDocument();
});

it('opens a suggested step in the guided view', async () => {
  const { user } = open();
  await user.click(byId('btn-criteria-suggested'));
  await user.click(byId('btn-suggested-open-functional'));
  expect(byId('btn-criteria-guided')).toHaveAttribute('aria-pressed', 'true');
  expect(title()).toBe(rulesBundle().path.find((g) => g.id === 'functional')!.question);
});

it('applies, changes and removes a criterion, and a decision ends when it is applied', async () => {
  const { user, onChange } = open();
  await user.click(byId('btn-defer-PM2'));
  expect(latest(onChange).review!.decisions).toEqual({ PM2: 'deferred' });
  await user.click(byId('btn-review-PM2'));
  await user.click(byId('btn-apply-PM2'));
  expect(latest(onChange).today).toEqual([{ code: 'PM2', strength: 'supporting' }]);
  expect(latest(onChange).review!.decisions).toEqual({});
  expect(document.getElementById('reason-PM2')).toBeNull();
  await user.click(byId('btn-edit-PM2'));
  await user.type(byId('reason-PM2'), 'Not in gnomAD');
  await user.click(byId('btn-apply-PM2'));
  expect(latest(onChange).today).toEqual([{ code: 'PM2', strength: 'supporting', reason: 'Not in gnomAD' }]);
  await user.click(byId('btn-remove-PM2'));
  expect(latest(onChange).today).toEqual([]);
});

it('saves an answer about the variant', async () => {
  const { user, onChange } = open();
  await user.click(screen.getByRole('button', { name: /answer optional variant context/i }));
  await user.click(screen.getByRole('button', { name: /predicted consequence.*missense/i }));
  expect(Object.keys(latest(onChange).review!.facts)).toHaveLength(1);
});

it('starts at the first group after other rules are loaded', async () => {
  const { user } = open();
  await user.click(byId('btn-next-group'));
  await user.click(byId('btn-toggle-custom-rules'));
  await user.click(byId('custom-rules-toml'));
  await user.paste((await builtinRules()).replace('version = "0.19.0-draft"', 'version = "9.9.9-custom"'));
  await user.click(byId('btn-load-custom-rules'));
  expect(title()).toBe(rulesBundle().path[0]!.question);
  expect(screen.getByText(/^Active rules:/)).toHaveTextContent('v9.9.9-custom (custom)');
});

it('stays in the open group when the case refuses other rules', async () => {
  const { user } = open(wasmNewCase(), 'The engine refused this case.');
  await user.click(byId('btn-next-group'));
  const second = title();
  await user.click(byId('btn-toggle-custom-rules'));
  await user.click(byId('custom-rules-toml'));
  await user.paste((await builtinRules()).replace('version = "0.19.0-draft"', 'version = "9.9.9-custom"'));
  await user.click(byId('btn-load-custom-rules'));
  expect(screen.getByRole('alert')).toHaveTextContent('The engine refused this case.');
  expect(title()).toBe(second);
  expect(screen.getByText(/^Active rules:/)).toHaveTextContent('v0.19.0-draft (built-in)');
});

it('remembers a kept criterion when applying the other one is refused', async () => {
  const { user } = open({ ...wasmNewCase(), today: [{ code: 'PM2', strength: 'supporting' }] }, 'The engine refused this case.');
  await user.type(screen.getByLabelText(/highest continental allele frequency/i), '0.08');
  await user.type(screen.getByLabelText(/alleles tested/i), '10000');
  await user.click(screen.getByRole('button', { name: /^keep pm2/i }));
  await user.click(byId('btn-review-BA1'));
  await user.click(byId('btn-apply-BA1'));
  expect(within(byId('crit-row-BA1')).getByRole('alert')).toHaveTextContent('The engine refused this case.');
  expect(screen.getByText(/You kept PM2; BA1 Stand-alone is not applied/i)).toBeInTheDocument();
});

it('shows an applied criterion only in its own row', () => {
  open({ ...wasmNewCase(), today: [{ code: 'PM2', strength: 'supporting', reason: 'Absent' }] });
  const pm2 = within(byId('crit-row-PM2'));
  expect(pm2.getByText(/^Applied · Supporting · /)).toBeInTheDocument();
  expect(pm2.getByText('Reason: Absent')).toBeInTheDocument();
  expect(within(byId('crit-row-BA1')).queryByText(/^Applied/)).toBeNull();
});
