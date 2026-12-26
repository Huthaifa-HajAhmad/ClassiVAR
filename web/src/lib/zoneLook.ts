import type { ClassKey } from './types';

const ZONE_COLOR: Record<ClassKey, string> = {
  benign: 'var(--class-b-fill)',
  likely_benign: 'var(--class-lb-fill)',
  vus: 'var(--class-vus-fill)',
  likely_pathogenic: 'var(--class-lp-fill)',
  pathogenic: 'var(--class-p-fill)',
};

export interface ZoneLook {
  color: string;
  opacity: number;
  isActive: boolean;
}

/** The class of the case is drawn in full colour and the others are dimmed. Without a class all are grey. */
export function zoneLook(zone: ClassKey, active: ClassKey | null, greyOpacity: number): ZoneLook {
  if (active === null) return { color: 'var(--muted)', opacity: greyOpacity, isActive: false };
  const isActive = zone === active;
  return { color: ZONE_COLOR[zone], opacity: isActive ? 1 : 0.42, isActive };
}
