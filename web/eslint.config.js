import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const TESTS = ['src/**/*.test.{ts,tsx}', 'src/test-setup.ts', 'src/test-fixtures/**'];

const ENGINE = {
  regex: '(^|/)pkg(/|$)',
  message: 'Use engine.ts, reviewEngine.ts or lib/variantNotation.ts: only they call the compiled engine.',
};
const FIXTURES = { regex: 'test-fixtures', message: 'Test data must not reach the app.' };
const COMPONENTS = { regex: '(^|/)components(/|$)', message: 'Components use lib and hooks, never the other way round.' };
const HOOKS = { regex: '(^|/)hooks(/|$)', message: 'lib holds plain functions; hooks use lib, never the other way round.' };

/** Which way imports may point: components → hooks → lib. */
const mayNotImport = (files, patterns, ignores = []) => ({
  files,
  ignores: [...TESTS, ...ignores],
  rules: { 'no-restricted-imports': ['error', { patterns }] },
});

export default tseslint.config(
  { ignores: ['dist', 'src/pkg', 'src/generated'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [...tseslint.configs.recommendedTypeChecked, jsxA11y.configs.recommended],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      // React ignores what an event handler returns, so an async handler is fine there.
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
      // The size limits of AGENTS.md. Code that was already over a limit is listed in
      // eslint-suppressions.json; `npm run lint` fails when an entry there is no longer needed.
      'max-lines': ['error', { max: 300 }],
      'max-lines-per-function': ['error', { max: 50 }],
      complexity: ['error', { max: 10 }],
    },
  },
  mayNotImport(['src/**'], [ENGINE, FIXTURES], ['src/engine.ts', 'src/reviewEngine.ts']),
  mayNotImport(['src/engine.ts', 'src/reviewEngine.ts'], [FIXTURES]),
  mayNotImport(['src/hooks/**'], [ENGINE, FIXTURES, COMPONENTS]),
  mayNotImport(['src/lib/**'], [ENGINE, FIXTURES, COMPONENTS, HOOKS], ['src/lib/variantNotation.ts']),
  mayNotImport(['src/lib/variantNotation.ts'], [FIXTURES, COMPONENTS, HOOKS]),
  {
    files: TESTS,
    rules: {
      // One `describe` block holds many tests, and a test may read parsed JSON or fake an async function.
      'max-lines': 'off',
      'max-lines-per-function': 'off',
      complexity: 'off',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
    },
  },
);
