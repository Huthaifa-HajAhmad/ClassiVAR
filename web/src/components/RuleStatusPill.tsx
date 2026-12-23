interface RuleStatusPillProps {
  status: string;
}

export function RuleStatusPill({ status }: RuleStatusPillProps) {
  const text = status.trim() || 'UNVERIFIED rules';
  return (
    <span className="rule-pill" role="status" aria-label={`Rule review status: ${text}`}>
      <span className="rule-pill-dot" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
