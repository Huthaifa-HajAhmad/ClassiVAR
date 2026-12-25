import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

function DialogHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <ConfirmDialog
        open={open}
        title="Confirm action"
        body="Are you sure?"
        confirmLabel="Proceed"
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}

describe('ConfirmDialog focus handling', () => {
  it('traps Tab/Shift+Tab inside the dialog and restores focus to the opener on close', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);

    const opener = screen.getByRole('button', { name: 'Open dialog' });
    opener.focus();
    await user.click(opener);

    const cancel = document.getElementById('btn-confirm-cancel')!;
    const proceed = document.getElementById('btn-confirm-proceed')!;
    expect(cancel).toHaveFocus();

    await user.tab();
    expect(proceed).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(proceed).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(opener).toHaveFocus();
  });

  it('closes on a click beside the dialog, not on a click inside it', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);
    await user.click(screen.getByRole('button', { name: 'Open dialog' }));

    await user.click(screen.getByText('Are you sure?'));
    const dialog = screen.getByRole('alertdialog');
    await user.click(dialog.parentElement!);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
