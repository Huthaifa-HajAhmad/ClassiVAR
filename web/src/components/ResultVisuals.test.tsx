import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Assessment, PictureMode } from '../lib/types';
import { BUILTIN_CLASS_MIN_POINTS } from '../test-fixtures/variantIntake';
import { ResultVisuals } from './ResultVisuals';

/** With these class limits the scale runs from −8 to +12, so 20 points fill it. */
const LIKELY_PATHOGENIC: Assessment = {
  status: 'UNVERIFIED rules',
  points: 7,
  classification: 'Likely pathogenic',
  reasons: [],
  items: [
    { code: 'BS1', points: -1, counted: true },
    { code: 'PS3', points: 8, counted: true },
    { code: 'PM1', points: 2, counted: false },
  ],
  warnings: [],
  classMinPoints: { ...BUILTIN_CLASS_MIN_POINTS, likelyBenign: -6, vus: 0, likelyPathogenic: 6, pathogenic: 10 },
};
const NO_CLASS: Assessment = { ...LIKELY_PATHOGENIC, classification: null, points: 0, items: [] };

function show(mode: PictureMode, assessment: Assessment, width?: number) {
  return render(<ResultVisuals assessment={assessment} mode={mode} width={width} />).container;
}

const attributes = (elements: Iterable<Element>, ...names: string[]) =>
  [...elements].map((element) => names.map((name) => element.getAttribute(name)));

describe('the dial', () => {
  it('marks only the class of the case, and turns the needle to the points', () => {
    const dial = show('dial', LIKELY_PATHOGENIC, 340);
    expect(screen.getByRole('img', { name: 'Classification dial showing Likely pathogenic at +7 points' })).toHaveStyle({
      maxWidth: '340px',
    });
    expect(attributes(dial.querySelectorAll('g > path'), 'stroke', 'stroke-width', 'opacity')).toEqual([
      ['var(--class-b-fill)', '14', '0.42'],
      ['var(--class-lb-fill)', '14', '0.42'],
      ['var(--class-vus-fill)', '14', '0.42'],
      ['var(--class-lp-fill)', '20', '1'],
      ['var(--class-p-fill)', '14', '0.42'],
    ]);
    expect([...dial.querySelectorAll('text')].map((text) => text.textContent)).toEqual(['B', 'LB', 'VUS', 'LP', 'P']);
    expect(attributes(dial.querySelectorAll('line'), 'x1', 'y1', 'x2', 'y2')).toEqual([['120', '112', '173.7', '58.3']]);
  });

  it('draws each counted criterion once, in the colour of its direction', () => {
    const dial = show('dial', LIKELY_PATHOGENIC);
    const steps = [...dial.querySelectorAll('svg > path')];
    expect(steps.map((step) => step.textContent)).toEqual(['PS3 +8', 'BS1 −1']);
    expect(attributes(steps, 'stroke', 'd')).toEqual([
      ['var(--pathogenic)', 'M 100.84 53.03 A 62 62 0 0 1 170.16 75.56'],
      ['var(--benign)', 'M 163.84 68.16 A 62 62 0 0 1 170.16 75.56'],
    ]);
  });

  it('has no needle and no marked class while there is no class', () => {
    const dial = show('dial', NO_CLASS);
    expect(screen.getByRole('img', { name: 'Classification dial with no active class' })).toHaveStyle({ maxWidth: '264px' });
    expect(dial.querySelector('line')).toBeNull();
    const looks = attributes(dial.querySelectorAll('g > path'), 'stroke', 'stroke-width', 'opacity');
    expect(looks).toEqual(Array(5).fill(['var(--muted)', '14', '0.35']));
  });
});

describe('the column', () => {
  it('gives each class its share of the bar and marks the points', () => {
    show('column', LIKELY_PATHOGENIC);
    const parts = [...screen.getByRole('img', { name: 'Points scale bar showing +7 points (Likely pathogenic)' }).children];
    const [marker, ...zones] = [...parts].reverse() as HTMLElement[];
    expect(zones.reverse().map(({ title, style }) => [title, style.left, style.width, style.opacity])).toEqual([
      ['Benign (−8 to −6)', '0%', '10%', '0.42'],
      ['Likely benign (−6 to 0)', '10%', '30%', '0.42'],
      ['Uncertain significance (VUS) (0 to +6)', '40%', '30%', '0.42'],
      ['Likely pathogenic (+6 to +10)', '70%', '20%', '1'],
      ['Pathogenic (+10 to +12)', '90%', '10%', '0.42'],
    ]);
    expect(marker?.style.left).toBe('75%');
  });

  it('is grey without a marker while there is no class', () => {
    show('column', NO_CLASS);
    const zones = [...screen.getByRole('img', { name: 'Points scale bar with no active class' }).children] as HTMLElement[];
    expect(zones.map(({ style }) => [style.background, style.opacity])).toEqual(Array(5).fill(['var(--muted)', '0.45']));
  });
});

describe('the track', () => {
  it('starts each block where the one before it ended', () => {
    const rows = [...show('track', LIKELY_PATHOGENIC).querySelectorAll('.track-row')];
    expect(rows.map((row) => row.textContent)).toEqual(['PS3 +8= +8', 'BS1 −1= +7']);
    expect(rows.map((row) => row.querySelector('.code-chip')!.className)).toEqual(['code-chip pathogenic', 'code-chip benign']);
    const blocks = rows.map((row) => row.querySelector<HTMLElement>('.track-row > div > div')!.style);
    expect(blocks.map(({ left, width, background }) => [left, width, background])).toEqual([
      ['40%', '40%', 'var(--pathogenic)'],
      ['75%', '5%', 'var(--benign)'],
    ]);
  });

  it('says so when nothing is counted', () => {
    show('track', NO_CLASS);
    expect(screen.getByText('No counted evidence blocks to draw yet.')).toBeInTheDocument();
  });
});
