/** What happened after a button was pressed, shown next to that button. */
export interface ActionNote {
  ok: boolean;
  message: string;
}

export function ActionNoteLine({ note }: { note: ActionNote | null | undefined }) {
  if (!note) return null;
  if (!note.ok) {
    return (
      <div className="notice warning span-all" role="alert">
        <span>{note.message}</span>
      </div>
    );
  }
  return (
    <p className="t-caption action-note span-all" role="status">
      {note.message}
    </p>
  );
}
