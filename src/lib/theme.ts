export type AppThemeId = 'blue' | 'green' | 'purple' | 'orange' | 'pink' | 'teal';
export type AppDisplayMode = 'default' | 'light' | 'dark';

export interface ThemeOption {
  id: AppThemeId;
  label: string;
  swatch: string;
  ring: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  { id: 'blue', label: 'Blue', swatch: '#2563EB', ring: '#93C5FD' },
  { id: 'green', label: 'Green', swatch: '#16A34A', ring: '#86EFAC' },
  { id: 'purple', label: 'Purple', swatch: '#9333EA', ring: '#D8B4FE' },
  { id: 'orange', label: 'Orange', swatch: '#EA580C', ring: '#FDBA74' },
  { id: 'pink', label: 'Pink', swatch: '#DB2777', ring: '#F9A8D4' },
  { id: 'teal', label: 'Teal', swatch: '#0D9488', ring: '#5EEAD4' },
];

export const THEME_STORAGE_KEY = 'topper_app_theme';
export const MODE_STORAGE_KEY = 'topper_app_mode';
export const DARK_MODE_STORAGE_KEY = 'topper_dark_mode';

export function isValidTheme(value: string | null): value is AppThemeId {
  return (
    value === 'blue' ||
    value === 'green' ||
    value === 'purple' ||
    value === 'orange' ||
    value === 'pink' ||
    value === 'teal'
  );
}

export function getSavedTheme(): AppThemeId {
  if (typeof window === 'undefined') return 'blue';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isValidTheme(saved) ? saved : 'blue';
  } catch {
    return 'blue';
  }
}

export function getSavedMode(): AppDisplayMode {
  if (typeof window === 'undefined') return 'default';
  try {
    const savedMode = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (savedMode === 'light' || savedMode === 'dark' || savedMode === 'default') {
      return savedMode;
    }
    const legacyDark = window.localStorage.getItem(DARK_MODE_STORAGE_KEY);
    if (legacyDark === 'on') return 'dark';
    return 'default';
  } catch {
    return 'default';
  }
}

export function getSavedDarkMode(): boolean {
  return getSavedMode() === 'dark';
}

export function applyThemeToDocument(theme: AppThemeId, mode: AppDisplayMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-mode', mode);
  root.setAttribute('data-dark', mode === 'dark' ? 'on' : 'off');
}

export function saveAndApplyTheme(theme: AppThemeId, mode: AppDisplayMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
    window.localStorage.setItem(DARK_MODE_STORAGE_KEY, mode === 'dark' ? 'on' : 'off');
  } catch {
    // ignore storage quota/privacy errors
  }
  applyThemeToDocument(theme, mode);
}

export function initStoredTheme(): { theme: AppThemeId; mode: AppDisplayMode } {
  const theme = getSavedTheme();
  const mode = getSavedMode();
  applyThemeToDocument(theme, mode);
  return { theme, mode };
}
