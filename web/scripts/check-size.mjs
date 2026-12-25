/**
 * Code that was over a size limit when the limits came keeps its size of that day as its
 * own limit, in size-limits.json. ESLint only counts the exceptions of a file, so without
 * this check a listed function could keep growing.
 *
 * `node scripts/check-size.mjs` fails when something grew. `--update` writes today's sizes.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { ESLint } from 'eslint';

const LIMITS = 'size-limits.json';
const RULES = ['complexity', 'max-lines', 'max-lines-per-function'];
/** "Function 'App' has too many lines (161). Maximum allowed is 50." names the function and its size. */
const MESSAGE = /^(.*?) has (?:too many lines \(|a complexity of )(\d+)/;

async function sizesNow() {
  const root = `${process.cwd().replaceAll('\\', '/')}/`;
  const sizes = {};
  for (const file of await new ESLint({ applySuppressions: true }).lintFiles(['.'])) {
    for (const { ruleId, message } of file.suppressedMessages.filter(({ ruleId: id }) => RULES.includes(id))) {
      const parts = MESSAGE.exec(message);
      if (!parts) throw new Error(`Cannot read the size in "${message}".`);
      const key = `${file.filePath.replaceAll('\\', '/').replace(root, '')} | ${parts[1]} | ${ruleId}`;
      (sizes[key] ??= []).push(Number(parts[2]));
    }
  }
  // Functions without a name share a key, so their sizes are compared from large to small.
  for (const list of Object.values(sizes)) list.sort((a, b) => b - a);
  return Object.fromEntries(Object.entries(sizes).sort(([a], [b]) => (a < b ? -1 : 1)));
}

const now = await sizesNow();
if (process.argv.includes('--update')) {
  const lines = Object.entries(now).map(([key, list]) => `  ${JSON.stringify(key)}: ${JSON.stringify(list)}`);
  writeFileSync(LIMITS, `{\n${lines.join(',\n')}\n}\n`);
} else {
  const limits = JSON.parse(readFileSync(LIMITS, 'utf8'));
  const grown = Object.entries(now).filter(([key, list]) => list.some((size, i) => size > (limits[key]?.[i] ?? 0)));
  for (const [key, list] of grown) {
    process.stderr.write(`${key}: now ${list.join(', ')}, allowed ${limits[key]?.join(', ') ?? 'nothing'}\n`);
  }
  if (grown.length > 0) {
    process.stderr.write('Split the code instead. After a rename, run: node scripts/check-size.mjs --update\n');
    process.exitCode = 1;
  }
}
