import { useSettings } from '../../state/settingsStore';
import { resolveTheme } from '../theme';

/**
 * True while the Christmas look is on: the Christmas theme, or Seasonal between 1 December and 6 January.
 * Every Christmas element (the gingerbread, the Christmas player icons, star lights, snow, the shooting star) is drawn
 * only when this is true, so the other looks stay free of them.
 */
export function useChristmas(): boolean {
  const theme = useSettings((s) => s.settings.theme);
  return resolveTheme(theme) === 'christmas';
}
