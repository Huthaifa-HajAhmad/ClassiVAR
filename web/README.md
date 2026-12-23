# ClassiVAR in a browser

This is a local preview of the public research workbench. No account is required. The rules are UNVERIFIED. Do not use the results as clinical reports.

## Build and run

Run these commands from the repository root with the project's Rust toolchain, Node.js 22.24 or newer and npm. Install the WebAssembly tools once.

```powershell
rustup target add wasm32-unknown-unknown
cargo install --locked wasm-bindgen-cli --version 0.2.130
npm --prefix web ci
powershell -ExecutionPolicy Bypass -File crates/classivar-wasm/build-wasm.ps1
npm --prefix web run build
```

On macOS use `sh crates/classivar-wasm/build-wasm.sh` for the WebAssembly build. Rebuild WebAssembly after changing Rust code or rules.

Start the lookup service in one terminal and leave it running.

```powershell
cargo run --locked -p classivar-api
```

In another terminal run `npm --prefix web run preview` and open the local address it prints, normally [http://localhost:4173](http://localhost:4173). For development use `npm --prefix web run dev` on port 5173. Only the built version caches the app for offline use.

## Working with cases

Enter a variant or open a desktop case. Choose the genome build for bare coordinates. Review the condition, keep observations and explicitly apply criteria. Use Save to download a case file. Keep recovery copy writes a single snapshot to this browser profile, including laboratory history. Later edits need another explicit snapshot. Restore copy is available at startup. Delete copy removes the snapshot. Avoid local copies on shared devices. Downloads may contain variant, gene and laboratory history.

The first online visit to the built version caches the app and its built-in rules. Reopen the same address offline in the same browser profile. Public lookups need a connection. Close all tabs for this site and reopen online to activate an installed update. Check the displayed rule version before working.

Guided follows the active rule file. Suggested ranks open questions and explains why each appears. All criteria supports direct search. The three views share one case. A suggestion, a worksheet reading or an imported report counts only after a curator explicitly applies evidence to today.

Use Evidence to check a ClinVar variation ID and import selected submissions. Use Result to reconstruct a report separately or simulate a change to today's evidence. Custom rules stay in memory until reset or reload. Changing rules clears undo history. Keep the original case file and rule file together.

## Verify

```powershell
node crates/classivar-wasm/tests/verify-wasm.mjs
npm --prefix web run lint
npm --prefix web run unused
npm --prefix web test
npm --prefix web run build
```

For browser checks use Python with Playwright and Microsoft Edge installed. The script serves the built app on a free port and runs the three offline journeys side by side.

```powershell
python -B web/tests/e2e/run.py
```

To use Playwright's own Chromium, set `CLASSIVAR_E2E_CHANNEL` to an empty value. To test a server that already runs, set `CLASSIVAR_E2E_URL` and start one test file directly.

The tests use real WebAssembly and the published RYR1 example. The first substitutes recorded or controlled responses for online lookups. The second disconnects its own browser session and checks the cached files.

The optional live journey runs with `python -B web/tests/e2e/clinvar_live_test.py`. It sends the public BRCA1 variation ID 17677 to ClinVar through the local service.

## Hosting

Serve the contents of `web/dist` from the root of an HTTPS site. Forward `/api/v1/` on that site to the local Rust service. Keep request bodies out of logs. The development and preview servers are for local testing. Before public release, agree on the host, provider request limits, privacy notice and support for updates.
