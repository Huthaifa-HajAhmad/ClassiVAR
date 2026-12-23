import '@testing-library/jest-dom/vitest';
import { beforeAll } from 'vitest';
import { engineBytes } from './test-fixtures/engineBytes';

// Components read variant names with the Rust reader, so every test file starts the engine.
beforeAll(async () => {
  const { default: startEngine } = await import('./pkg/classivar_wasm.js');
  await startEngine({ module_or_path: await engineBytes() });
});
