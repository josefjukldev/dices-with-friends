/** What the person picks in Settings. "seasonal" is game night, with Christmas from 1 December to 6 January. */
export type ThemeSetting = 'seasonal' | 'gamenight' | 'christmas' | 'light' | 'dark';
/** The look actually shown (the value of <html data-theme>). */
export type AppTheme = Exclude<ThemeSetting, 'seasonal'>;

export const THEME_SETTINGS: ThemeSetting[] = ['seasonal', 'gamenight', 'christmas', 'light', 'dark'];

/** 1 December to 6 January (Epiphany), by the phone's local date. */
export function isChristmasSeason(d: Date): boolean {
  const m = d.getMonth();
  return m === 11 || (m === 0 && d.getDate() <= 6);
}

export function resolveTheme(setting: ThemeSetting, now: Date = new Date()): AppTheme {
  if (setting === 'seasonal') return isChristmasSeason(now) ? 'christmas' : 'gamenight';
  return setting;
}

/** Browser bar colour per look (the page background). */
export const THEME_COLOR: Record<AppTheme, string> = {
  gamenight: '#1D2145',
  christmas: '#0F3D2E',
  light: '#F2F4F7',
  dark: '#14171C'
};

/** Shows a look: sets <html data-theme> and the browser bar colour. */
export function applyTheme(setting: ThemeSetting, now: Date = new Date()): AppTheme {
  const theme = resolveTheme(setting, now);
  if (typeof document === 'undefined') return theme;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
  return theme;
}
