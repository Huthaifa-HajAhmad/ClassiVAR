export type StatusArea = 'gene' | 'condition' | 'evidence';

export interface AreaStatusText {
  area: StatusArea;
  text: string;
}

/** What just changed, shown beside the part of the page where the curator made the change. */
export function AreaStatus({ area, status }: { area: StatusArea; status: AreaStatusText | null }) {
  if (status?.area !== area) return null;
  return (
    <div className="notice confirm" role="status" data-area={area}>
      {status.text}
    </div>
  );
}
