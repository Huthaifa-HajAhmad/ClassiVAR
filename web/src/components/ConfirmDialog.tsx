import { useModalFocus } from '../hooks/useModalFocus';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { dialogRef, firstRef } = useModalFocus(open, onCancel);

  if (!open) return null;

  function closeOnBackdrop(event: React.MouseEvent) {
    // A click inside the dialog arrives here too, but with another target.
    if (event.target === event.currentTarget) onCancel();
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={closeOnBackdrop}>
      <div
        ref={dialogRef}
        className="cv-panel modal-panel"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-body"
      >
        <h2 id="confirm-dialog-title" className="t-heading">
          {title}
        </h2>
        <p id="confirm-dialog-body" className="t-body muted">
          {body}
        </p>
        <div className="row end">
          <button ref={firstRef} id="btn-confirm-cancel" type="button" className="btn secondary" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button id="btn-confirm-proceed" type="button" className="btn primary" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
