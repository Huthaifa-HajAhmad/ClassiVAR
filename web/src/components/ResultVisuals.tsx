import type { Assessment, PictureMode } from '../lib/types';
import { ClassColumn } from './ClassColumn';
import { ClassDial } from './ClassDial';
import { EvidenceTrack } from './EvidenceTrack';

interface ResultVisualsProps {
  assessment: Assessment;
  mode: PictureMode;
  width?: number;
}

/** The picture of the class that the curator chose. */
export function ResultVisuals({ assessment, mode, width }: ResultVisualsProps) {
  if (mode === 'column') return <ClassColumn assessment={assessment} />;
  if (mode === 'track') return <EvidenceTrack assessment={assessment} />;
  return <ClassDial assessment={assessment} width={width} />;
}
