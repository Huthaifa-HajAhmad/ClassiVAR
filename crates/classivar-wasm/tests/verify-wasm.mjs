// Verifies actual compiled WebAssembly (web/src/pkg/ + web/src/engine.ts)
// against native classivar-core on all 13,864 ERepo rows and all today safety cases.
//
// Usage: node crates/classivar-wasm/tests/verify-wasm.mjs

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..', '..', '..');
const engineTsUrl = pathToFileURL(resolve(repoRoot, 'web', 'src', 'engine.ts')).href;
const pkgJsUrl = pathToFileURL(resolve(repoRoot, 'web', 'src', 'pkg', 'classivar_wasm.js')).href;
const pkgWasmPath = resolve(repoRoot, 'web', 'src', 'pkg', 'classivar_wasm_bg.wasm');

function loadNativeBaseline() {
  const stdout = execFileSync(
    'cargo',
    ['run', '--quiet', '--locked', '-p', 'classivar-wasm', '--example', 'native_parity_dump'],
    { cwd: repoRoot, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' },
  );
  return JSON.parse(stdout);
}

async function main() {
  console.log('1. Collecting native classivar-core baseline (criteria, safety cases, 13,864 ERepo rows)...');
  const baseline = loadNativeBaseline();
  assert.equal(baseline.erepo_rows.length, 13864, 'expected 13,864 ERepo rows');

  console.log('2. Importing web/src/engine.ts and verifying pre-init guards...');
  const engine = await import(engineTsUrl);

  for (const [name, fn] of [
    ['newCase', () => engine.newCase()],
    ['loadCase', () => engine.loadCase('{}')],
    ['saveCase', () => engine.saveCase({})],
    ['criteria', () => engine.criteria()],
    ['assess', () => engine.assess({})],
  ]) {
    assert.throws(fn, Error, `${name} must throw Error before initEngine()`);
  }

  console.log('3. Initializing actual WebAssembly via initEngine() (idempotency check)...');
  const wasmBytes = await readFile(pkgWasmPath);
  await engine.initEngine(wasmBytes);
  await engine.initEngine(wasmBytes);

  console.log('4. Verifying criteria() parity (28 criteria, guides, geneLevels, strengths)...');
  const wasmCriteria = engine.criteria();
  assert.deepEqual(wasmCriteria, baseline.criteria, 'WASM criteria() must equal native criteria');
  assert.equal(wasmCriteria.length, 28);

  console.log('5. Verifying newCase / loadCase / saveCase round-trip & invalid input rejection...');
  const created = engine.newCase();
  assert.equal(created.format, 4);
  assert.equal(created.gene_decision, 'not_decided');
  assert.deepEqual(created.today, []);
  assert.deepEqual(created.records, []);
  const createdSaved = engine.saveCase(created);
  assert.deepEqual(engine.loadCase(createdSaved), created);

  const loadedFull = engine.loadCase(baseline.full_case_json);
  const savedFull = engine.saveCase(loadedFull);
  assert.deepEqual(engine.loadCase(savedFull), loadedFull, 'full CaseFile must preserve every field');
  const fullResult = engine.assess(loadedFull);
  assert.equal(fullResult.classification, 'Pathogenic');
  assert.equal(fullResult.points, 12);
  assert.equal(fullResult.status, `UNVERIFIED rules v${baseline.rules_version}`);

  // Invalid inputs must throw Error instances.
  for (const bad of ['{broken', JSON.stringify({ format: 999 }), 'null']) {
    assert.throws(() => engine.loadCase(bad), Error);
  }
  assert.throws(() => engine.loadCase(123), Error);
  assert.throws(() => engine.saveCase(null), Error);
  assert.throws(() => engine.assess(null), Error);

  const withExtraField = { ...loadedFull, unexpected_extra: true };
  assert.throws(() => engine.saveCase(withExtraField), Error, 'unknown fields must throw Error');
  assert.throws(() => engine.assess(withExtraField), Error, 'unknown fields must throw Error');

  // > 4 MB input must throw Error.
  const huge = ' '.repeat(4 * 1024 * 1024 + 16);
  assert.throws(() => engine.loadCase(huge), Error, 'oversized case must throw Error');

  console.log(`6. Verifying all ${baseline.safety_cases.length} today safety cases (native vs WASM via engine.ts)...`);
  for (const tc of baseline.safety_cases) {
    const parsedCase = JSON.parse(tc.case_json);
    if (tc.expected_ok !== null) {
      const actual = engine.assess(parsedCase);
      assert.deepEqual(actual, tc.expected_ok, `safety case mismatch: ${tc.name}`);
      assert.equal(actual.status, `UNVERIFIED rules v${baseline.rules_version}`, `status missing in ${tc.name}`);
    } else {
      assert.throws(
        () => engine.assess(parsedCase),
        (err) => err instanceof Error && err.message.length > 0,
        `safety case ${tc.name} should throw Error (native err: ${tc.expected_err})`,
      );
    }
  }

  console.log('7. Verifying all 13,864 ERepo rows through actual compiled WASM vs native classivar-core...');
  const pkg = await import(pkgJsUrl);
  await pkg.default({ module_or_path: await readFile(pkgWasmPath) });

  let noEvidence = 0;
  let unreadable = 0;
  let scorable = 0;
  let finalAgrees = 0;
  let withheld = 0;
  let withheldTableAgrees = 0;
  let withheldResidual = 0;
  let pointsAgree = 0;
  let tableOnlyAgree = 0;

  for (let i = 0; i < baseline.erepo_rows.length; i += 1) {
    const row = baseline.erepo_rows[i];
    const actual = JSON.parse(pkg.assess_erepo_row_json(row.met));
    assert.deepEqual(actual, row.native, `ERepo row ${i} (${row.met}) differed between native and WASM`);

    if (actual.kind === 'no_evidence') {
      noEvidence += 1;
    } else if (actual.kind === 'unreadable') {
      unreadable += 1;
    } else {
      scorable += 1;
      const fAgree = actual.classification === row.panel_class;
      const tAgree = actual.classic_classification === row.panel_class;
      if (fAgree) {
        finalAgrees += 1;
        pointsAgree += 1;
      } else if (tAgree) {
        tableOnlyAgree += 1;
      }
      if (actual.withheld) {
        withheld += 1;
        if (tAgree) withheldTableAgrees += 1;
        else withheldResidual += 1;
      }
    }
  }

  const withEvidence = baseline.erepo_rows.length - noEvidence;
  const combinedAgree = pointsAgree + tableOnlyAgree;
  assert.deepEqual(
    {
      total_rows: baseline.erepo_rows.length,
      no_evidence: noEvidence,
      unreadable,
      with_evidence: withEvidence,
      scorable,
      final_agrees: finalAgrees,
      combined_agree: combinedAgree,
      withheld,
      withheld_table_agrees: withheldTableAgrees,
      withheld_residual: withheldResidual,
    },
    baseline.erepo_summary,
    'WASM ERepo summary must match native baseline exactly',
  );

  console.log(
    `PASS: 100% parity across 28 criteria, ${baseline.safety_cases.length} today safety cases, and all ${baseline.erepo_rows.length} ERepo rows ` +
      `(scorable=${scorable}, final_agrees=${finalAgrees}, combined_agree=${combinedAgree}, withheld=${withheld}).`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
