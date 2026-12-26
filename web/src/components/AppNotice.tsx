import type { NoticeState } from '../hooks/useCaseSession';

export function AppNotice({ notice, onDismiss }: { notice: NoticeState; onDismiss: () => void }) {
  return (
    <div className={`notice ${notice.kind}`} role={notice.kind === 'warning' ? 'alert' : 'status'}>
      <div className="notice-row">
        <span>{notice.text}</span>
        <button id="btn-dismiss-notice" type="button" className="btn quiet sm" onClick={onDismiss}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
