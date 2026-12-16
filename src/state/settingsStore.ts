import { create } from 'zustand';
import { getSettings, saveSettings } from '../storage/repo';
import { DEFAULT_SETTINGS } from '../storage/types';
import type { Settings } from '../storage/types';
import { setHaptics, setSound } from '../platform/haptics';
import { applyTheme } from '../ui/theme';

interface SettingsState {
  settings: Settings;
  loaded: boolean;
  load: () => Promise<void>;
  update: (patch: Partial<Settings>) => Promise<void>;
}

function apply(s: Settings): void {
  document.documentElement.lang = s.language;
  applyTheme(s.theme);
  setHaptics(s.vibration);
  setSound(s.sound);
}

export const useSettings = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  load: async () => {
    const s = await getSettings();
    apply(s);
    set({ settings: s, loaded: true });
  },
  update: async (patch) => {
    const next = { ...get().settings, ...patch };
    apply(next);
    set({ settings: next });
    await saveSettings(next);
  }
}));

// Show the default look before the saved settings load, so there is no flash of another theme.
applyTheme(DEFAULT_SETTINGS.theme);
// A phone left open across 1 December or 7 January switches look when it comes back.
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') applyTheme(useSettings.getState().settings.theme);
  });
