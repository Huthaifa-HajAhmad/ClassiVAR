import { render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { initEngine } from '../../engine';
import { engineBytes } from '../../test-fixtures/engineBytes';
import { REAL_RYR1_CASE } from '../../test-fixtures/realCase';
import { CombiningTableCard } from './CombiningTableCard';

const STATUS = 'UNVERIFIED rules';

describe('CombiningTableCard', () => {
  beforeAll(async () => {
    await initEngine(await engineBytes());
  });

  it('names the met row in words, not by colour alone, beside the rule status', () => {
    render(<CombiningTableCard file={REAL_RYR1_CASE} status={STATUS} />);
    const card = screen.getByRole('region', { name: 'The 2015 combining table' });
    expect(card).toHaveTextContent('The 2015 table gives Pathogenic.');
    expect(card).toHaveTextContent(STATUS);
    const pathogenic = within(card).getAllByRole('group')[0]!;
    expect(within(pathogenic).getByText('≥2 Strong').closest('li')).toHaveTextContent('Met');
  });

  it('is absent when no criterion is applied', () => {
    render(<CombiningTableCard file={{ ...REAL_RYR1_CASE, today: [] }} status={STATUS} />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});
