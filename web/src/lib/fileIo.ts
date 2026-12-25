import type { CriteriaViewMode, PictureMode, ThemeMode } from './types';

export function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file.'));
    reader.readAsText(file);
  });
}

export function downloadJsonFile(filename: string, contents: string): void {
  const blob = new Blob([contents], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function readStoredTheme(): ThemeMode {
  try {
    return window.localStorage.getItem('classivar-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function writeStoredTheme(theme: ThemeMode): void {
  const doc = document;
  const style = doc.createElement('style');
  style.textContent = '*,*::before,*::after{transition:none !important}';
  const changed = doc.documentElement.dataset.theme !== theme;
  if (changed && doc.head) doc.head.appendChild(style);
  doc.documentElement.dataset.theme = theme;
  if (changed && doc.head) {
    void doc.documentElement.offsetHeight;
    let removed = false;
    const remove = () => {
      if (removed) return;
      removed = true;
      style.remove();
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(remove);
    setTimeout(remove, 50);
  }
  try {
    window.localStorage.setItem('classivar-theme', theme);
  } catch {
    /* ignore storage restrictions */
  }
}

export function readStoredPicture(): PictureMode {
  try {
    const val = window.localStorage.getItem('classivar-picture');
    return val === 'column' || val === 'track' ? val : 'dial';
  } catch {
    return 'dial';
  }
}

export function writeStoredPicture(mode: PictureMode): void {
  try {
    window.localStorage.setItem('classivar-picture', mode);
  } catch {
    /* ignore storage restrictions */
  }
}

export function readStoredCriteriaView(): CriteriaViewMode {
  try {
    const val = window.localStorage.getItem('classivar-criteria-view');
    return val === 'suggested' || val === 'all' ? val : 'guided';
  } catch {
    return 'guided';
  }
}

export function writeStoredCriteriaView(mode: CriteriaViewMode): void {
  try {
    window.localStorage.setItem('classivar-criteria-view', mode);
  } catch {
    /* ignore storage restrictions */
  }
}
