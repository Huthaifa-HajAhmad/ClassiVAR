import { useEffect, useState } from 'react';
import {
  readStoredInterpCollapsed,
  readStoredInterpWidth,
  writeStoredInterpCollapsed,
  writeStoredInterpWidth,
} from '../lib/workspaceLayout';

/** The width of the interpretation panel and whether it is folded away; the browser remembers both. */
export function useInterpretationLayout() {
  const [width, setWidth] = useState<number>(readStoredInterpWidth);
  const [collapsed, setCollapsed] = useState<boolean>(readStoredInterpCollapsed);

  useEffect(() => writeStoredInterpWidth(width), [width]);
  useEffect(() => writeStoredInterpCollapsed(collapsed), [collapsed]);

  return { width, setWidth, collapsed, setCollapsed };
}
