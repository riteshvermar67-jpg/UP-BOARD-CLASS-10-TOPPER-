export type ClassLevel = '10' | '12';

export const CLASS_LEVEL_STORAGE_KEY = 'topper_selected_class';

export function isValidClassLevel(value: string | null | undefined): value is ClassLevel {
  return value === '10' || value === '12';
}

export function getSavedClassLevel(): ClassLevel | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(CLASS_LEVEL_STORAGE_KEY);
    return isValidClassLevel(val) ? val : null;
  } catch {
    return null;
  }
}

export function saveClassLevel(level: ClassLevel): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLASS_LEVEL_STORAGE_KEY, level);
  } catch {
    // ignore storage errors
  }
}

export function clearSavedClassLevel(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CLASS_LEVEL_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
