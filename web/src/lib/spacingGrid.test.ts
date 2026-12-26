/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

const STYLE_SHEETS = import.meta.glob<string>('../styles/*.css', { query: '?raw', import: 'default', eager: true });
const COMPONENTS = import.meta.glob<string>(['../**/*.tsx', '!../**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/**
 * docs/design/DESIGN.md allows only these distances (in pixels). One shared scale is what makes
 * cards, rows and forms line up with each other.
 */
const SCALE = new Set([0, 1, 4, 8, 12, 16, 24, 32]);
const SPACING = /(?:^|[;{])\s*(?:gap|row-gap|column-gap|padding(?:-\w+)*|margin(?:-\w+)*)\s*:\s*([^;}]+)/g;
const INLINE_SPACING = /\b(?:gap|rowGap|columnGap|padding\w*|margin\w*)\s*:\s*['"`\d-]/;

function offendingLines(files: Record<string, string>, isOffending: (line: string) => boolean): string[] {
  return Object.entries(files).flatMap(([name, text]) =>
    text.split('\n').flatMap((line, index) => (isOffending(line) ? [`${name}:${index + 1} ${line.trim()}`] : [])),
  );
}

function isOffScale(line: string): boolean {
  const values = [...line.matchAll(SPACING)].map(([, value]) => value).join(' ');
  return [...values.matchAll(/(\d+(?:\.\d+)?)px/g)].some(([, pixels]) => !SCALE.has(Number(pixels)));
}

describe('spacing', () => {
  it('reads the files', () => {
    expect(STYLE_SHEETS['../styles/controls.css']).toContain('.btn');
    expect(Object.keys(COMPONENTS).length).toBeGreaterThan(30);
  });

  it('sees every distance on a line, also in a rule written on one line', () => {
    expect(isOffScale('.a { margin: 0; padding-left: 18px; }')).toBe(true);
    expect(isOffScale('.a { margin: 0; padding-left: 16px; }')).toBe(false);
  });

  it('uses only the distances of the design scale in the style sheets', () => {
    expect(offendingLines(STYLE_SHEETS, isOffScale)).toEqual([]);
  });

  it('is set by shared classes, not by inline styles in components', () => {
    expect(offendingLines(COMPONENTS, (line) => INLINE_SPACING.test(line))).toEqual([]);
  });
});
