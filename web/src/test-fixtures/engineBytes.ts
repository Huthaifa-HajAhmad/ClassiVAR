// Files that tests read from disk, because jsdom cannot fetch them. The Node module is
// named in a variable so the type check needs no Node types.
const FS_MODULE: string = 'node:' + 'fs/promises';

interface FileReader {
  readFile: {
    (path: string): Promise<Uint8Array<ArrayBuffer>>;
    (path: string, encoding: string): Promise<string>;
  };
}

/** The compiled engine. */
export async function engineBytes(): Promise<Uint8Array<ArrayBuffer>> {
  const { readFile } = (await import(/* @vite-ignore */ FS_MODULE)) as FileReader;
  return readFile('src/pkg/classivar_wasm_bg.wasm');
}

/** The built-in rule file, as text. */
export async function builtinRules(): Promise<string> {
  const { readFile } = (await import(/* @vite-ignore */ FS_MODULE)) as FileReader;
  return readFile('../rules/acmg-amp-points.toml', 'utf8');
}
