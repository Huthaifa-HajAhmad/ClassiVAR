import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import initWasm from '../../pkg/classivar_wasm.js';
import { resetCustomRules, rulesBundle, type RulesBundle } from '../../reviewEngine';
import { wasmNewCase } from '../../test-fixtures/criteriaHarness';
import { builtinRules, engineBytes } from '../../test-fixtures/engineBytes';
import { CustomRulesPanel } from './CustomRulesPanel';

const REFUSED = 'The case refused these rules.';
const byId = (id: string) => document.getElementById(id)!;
let builtin = '';
const REVIEWED = () => builtin.replace(/^status = .*$/m, 'status = "reviewed"\nreviewed_by = "Test"\nreviewed_on = "2026-12-21"');
const rulesNamed = (version: string) => builtin.replace('version = "0.19.0-draft"', `version = "${version}"`);

beforeAll(async () => {
  await initWasm({ module_or_path: await engineBytes() });
  builtin = await builtinRules();
});
beforeEach(() => {
  resetCustomRules();
});

/** `answer` stands for the page: it can refuse the loaded rules with a text. */
function open(answer: () => string | null = () => null) {
  const onLoaded = vi.fn<(bundle: RulesBundle) => string | null>(answer);
  function Page() {
    const [meta, setMeta] = useState(rulesBundle().meta);
    return (
      <CustomRulesPanel
        meta={meta}
        caseFile={wasmNewCase()}
        onLoaded={(bundle) => {
          const error = onLoaded(bundle);
          if (!error) setMeta(bundle.meta);
          return error;
        }}
      />
    );
  }
  render(<Page />);
  return { user: userEvent.setup(), onLoaded };
}

async function give(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.clear(byId('custom-rules-toml'));
  await user.click(byId('custom-rules-toml'));
  await user.paste(text);
}

it('shows the active rules with their status, and nothing without rules', async () => {
  const { user } = open();
  const active = screen.getByText(/^Active rules:/);
  expect(active).toHaveTextContent('Active rules: acmg-amp-points v0.19.0-draft (built-in)');
  expect(active.nextSibling).toHaveTextContent(/UNVERIFIED/);
  expect(document.getElementById('btn-reset-rules')).toBeNull();
  expect(document.getElementById('custom-rules-toml')).toBeNull();
  await user.click(byId('btn-toggle-custom-rules'));
  expect(byId('btn-toggle-custom-rules')).toHaveAttribute('aria-expanded', 'true');
  expect(byId('btn-toggle-custom-rules')).toHaveTextContent('Hide rules loader');
  expect(byId('btn-validate-custom-rules')).toBeDisabled();
  expect(byId('btn-load-custom-rules')).toBeDisabled();

  const { container } = render(<CustomRulesPanel meta={null} caseFile={wasmNewCase()} onLoaded={() => null} />);
  expect(container).toBeEmptyDOMElement();
});

it('checks a file without switching to it, and replaces the message by the next result', async () => {
  const { user, onLoaded } = open();
  await user.click(byId('btn-toggle-custom-rules'));
  await give(user, rulesNamed('9.9.9-check'));
  await user.click(byId('btn-validate-custom-rules'));
  expect(screen.getByRole('status')).toHaveTextContent(/^Valid rule file: acmg-amp-points v9\.9\.9-check \(28 criteria, UNVERIFIED .*\)\.$/);
  expect(onLoaded).not.toHaveBeenCalled();
  expect(rulesBundle().meta.version).toBe('0.19.0-draft');

  await give(user, 'not toml [');
  await user.click(byId('btn-validate-custom-rules'));
  expect(screen.getByRole('alert')).not.toBeEmptyDOMElement();
  expect(screen.queryByRole('status')).toBeNull();
});

it('loads rules and returns to the built-in ones', async () => {
  const { user } = open();
  await user.click(byId('btn-toggle-custom-rules'));
  await give(user, rulesNamed('9.9.1'));
  await user.click(byId('btn-load-custom-rules'));
  expect(screen.getByRole('status')).toHaveTextContent('Loaded custom rules: acmg-amp-points v9.9.1.');
  expect(screen.getByText(/^Active rules:/)).toHaveTextContent('v9.9.1 (custom)');
  await user.click(byId('btn-reset-rules'));
  expect(screen.getByRole('status')).toHaveTextContent('Restored built-in rules: acmg-amp-points v0.19.0-draft.');
  expect(rulesBundle().meta.isCustom).toBe(false);
});

it('goes back to the rules before when the page refuses the new ones', async () => {
  const answers: (string | null)[] = [REFUSED, null, REFUSED, REFUSED];
  const { user } = open(() => answers.shift() ?? null);
  await user.click(byId('btn-toggle-custom-rules'));
  await give(user, rulesNamed('9.9.1'));
  await user.click(byId('btn-load-custom-rules'));
  expect(screen.getByRole('alert')).toHaveTextContent(REFUSED);
  expect(rulesBundle().meta.version).toBe('0.19.0-draft');

  await user.click(byId('btn-load-custom-rules'));
  await give(user, rulesNamed('9.9.2'));
  await user.click(byId('btn-load-custom-rules'));
  expect(screen.getByRole('alert')).toHaveTextContent(REFUSED);
  expect(rulesBundle().meta.version).toBe('9.9.1');

  await user.click(byId('btn-reset-rules'));
  expect(screen.getByRole('alert')).toHaveTextContent(REFUSED);
  expect(rulesBundle().meta.version).toBe('9.9.1');
});

it('keeps the rules when a file cannot be loaded, and says why', async () => {
  const { user, onLoaded } = open();
  await user.click(byId('btn-toggle-custom-rules'));
  await give(user, 'not toml [');
  await user.click(byId('btn-load-custom-rules'));
  expect(screen.getByRole('alert')).not.toBeEmptyDOMElement();
  expect(onLoaded).not.toHaveBeenCalled();
  expect(rulesBundle().meta.version).toBe('0.19.0-draft');
});

it.each(['btn-validate-custom-rules', 'btn-load-custom-rules'])('passes the sign-offs along with rules marked reviewed: %s', async (button) => {
  const { user } = open();
  await user.click(byId('btn-toggle-custom-rules'));
  await give(user, REVIEWED());
  await user.click(byId(button));
  const withoutSignoffs = screen.getByRole('alert').textContent;
  await user.type(byId('custom-signoffs-toml'), '   ');
  await user.click(byId(button));
  expect(screen.getByRole('alert')).toHaveTextContent(withoutSignoffs);
  await user.click(byId('custom-signoffs-toml'));
  await user.paste('not toml [');
  await user.click(byId(button));
  expect(screen.getByRole('alert').textContent).not.toBe(withoutSignoffs);
});

it('puts a chosen file in the text box, and the same file can be chosen again', async () => {
  const { user } = open();
  await user.click(byId('btn-toggle-custom-rules'));
  const input = byId('custom-rules-file') as HTMLInputElement;
  await user.upload(input, new File(['[meta]'], 'rules.toml', { type: 'text/plain' }));
  await waitFor(() => expect(byId('custom-rules-toml')).toHaveValue('[meta]'));
  expect(input.value).toBe('');
});
