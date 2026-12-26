import { useEffect, useState } from 'react';
import {
  readStoredCriteriaView,
  readStoredPicture,
  readStoredTheme,
  writeStoredCriteriaView,
  writeStoredPicture,
  writeStoredTheme,
} from '../lib/fileIo';
import type { CriteriaViewMode, PictureMode, ThemeMode } from '../lib/types';

/** How this person likes to see the app. Kept in this browser, never in the case. */
export function usePreferences() {
  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme);
  const [pictureMode, setPictureMode] = useState<PictureMode>(readStoredPicture);
  const [criteriaView, setCriteriaView] = useState<CriteriaViewMode>(readStoredCriteriaView);

  useEffect(() => writeStoredTheme(theme), [theme]);
  useEffect(() => writeStoredPicture(pictureMode), [pictureMode]);
  useEffect(() => writeStoredCriteriaView(criteriaView), [criteriaView]);

  return {
    theme,
    toggleTheme: () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light')),
    pictureMode,
    setPictureMode,
    criteriaView,
    setCriteriaView,
  };
}
