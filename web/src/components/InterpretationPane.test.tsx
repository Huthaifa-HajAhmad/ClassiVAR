import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Assessment } from '../lib/types';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { BUILTIN_CLASS_MIN_POINTS } from '../test-fixtures/variantIntake';
import { InterpretationPane } from './InterpretationPane';

const NOTHING_COUNTED: Assessment = {
  status: 'UNVERIFIED rules', points: 0, classification: null, reasons: [], items: [], warnings: [],
  classMinPoints: BUILTIN_CLASS_MIN_POINTS,
};

function show(assessment: Assessment = NOTHING_COUNTED, collapsed = false) {
  const onWidthChange = vi.fn();
  const onCollapsedChange = vi.fn();
  render(
    <InterpretationPane
      caseFile={REAL_RYR1_CASE}
      assessment={assessment}
      pictureMode="dial"
      width={300}
      collapsed={collapsed}
      onWidthChange={onWidthChange}
      onCollapsedChange={onCollapsedChange}
      onOpenResult={vi.fn()}
    />,
  );
  return { onWidthChange, onCollapsedChange };
}

describe('InterpretationPane', () => {
  it('grows when its edge is dragged to the left, within its limits, until the pointer is released', () => {
    const { onWidthChange } = show();
    const edge = screen.getByRole('separator');
    const capture = vi.fn();
    edge.setPointerCapture = capture;

    fireEvent.pointerMove(edge, { clientX: 100 });
    expect(onWidthChange).not.toHaveBeenCalled();

    fireEvent.pointerDown(edge, { clientX: 500, pointerId: 7 });
    expect(capture).toHaveBeenCalledWith(7);
    expect(edge).toHaveClass('is-dragging');
    fireEvent.pointerMove(edge, { clientX: 450 });
    fireEvent.pointerMove(edge, { clientX: 520 });
    fireEvent.pointerMove(edge, { clientX: 0 });
    expect(onWidthChange.mock.calls).toEqual([[350], [280], [520]]);

    fireEvent.pointerUp(edge);
    expect(edge).not.toHaveClass('is-dragging');
    fireEvent.pointerMove(edge, { clientX: 400 });
    expect(onWidthChange).toHaveBeenCalledTimes(3);

    fireEvent.pointerDown(edge, { clientX: 500 });
    fireEvent.pointerCancel(edge);
    expect(edge).not.toHaveClass('is-dragging');
  });

  it('goes back to its first width on a double click, and leaves other keys alone', () => {
    const { onWidthChange } = show();
    const edge = screen.getByRole('separator');
    expect(fireEvent.keyDown(edge, { key: 'a' })).toBe(true);
    expect(onWidthChange).not.toHaveBeenCalled();
    fireEvent.doubleClick(edge);
    expect(onWidthChange).toHaveBeenLastCalledWith(332);
    expect(fireEvent.keyDown(edge, { key: ' ' })).toBe(false);
    expect(onWidthChange).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(edge, { key: 'ArrowRight' });
    expect(onWidthChange).toHaveBeenLastCalledWith(280);
  });

  it.each<[string, Partial<Assessment>]>([
    ['0', {}],
    ['!', { items: [{ code: 'PM2', points: 1, counted: true }] }],
    ['+7', { classification: 'Likely pathogenic', points: 7 }],
  ])('shows %s on the folded panel and opens it', (label, change) => {
    const { onCollapsedChange } = show({ ...NOTHING_COUNTED, ...change }, true);
    const expand = screen.getByRole('button', { name: 'Expand interpretation panel' });
    expect(expand.querySelector('.t-figure')).toHaveTextContent(label);
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expand);
    expect(onCollapsedChange).toHaveBeenCalledWith(false);
  });
});
