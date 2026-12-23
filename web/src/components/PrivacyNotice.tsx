import { IconShield } from './Icons';

interface PrivacyNoticeProps {
  serviceLabel: string;
  summary?: string;
}

export function PrivacyNotice({ serviceLabel, summary }: PrivacyNoticeProps) {
  return (
    <p className="privacy-inline" role="note">
      <IconShield size={13} />
      <span>
        <strong>Privacy notice:</strong>{' '}
        {summary
          ? `${summary} Never enter patient identifiers.`
          : `Lookup sends only the public query below to ${serviceLabel}. Never enter patient identifiers.`}
      </span>
    </p>
  );
}
