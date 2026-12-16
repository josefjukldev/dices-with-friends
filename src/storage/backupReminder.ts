import type { Game, Settings } from './types';

export const REMIND_AFTER_GAMES = 5;
export const REMIND_AFTER_DAYS = 30;
export const SNOOZE_DAYS = 7;
const DAY = 86_400_000;

/**
 * True when the archive has grown since the last export enough to be worth a nudge: five new games,
 * or a month since the last export (or since the oldest game when there never was one).
 */
export function shouldRemindBackup(
  games: Pick<Game, 'createdAt'>[],
  s: Pick<Settings, 'lastExportAt' | 'backupReminder' | 'backupSnoozeUntil'>,
  now: number
): boolean {
  if (!s.backupReminder || games.length === 0) return false;
  if (s.backupSnoozeUntil && now < s.backupSnoozeUntil) return false;
  const since = s.lastExportAt ?? 0;
  const fresh = games.filter((g) => g.createdAt > since).length;
  if (fresh === 0) return false;
  if (fresh >= REMIND_AFTER_GAMES) return true;
  const from = s.lastExportAt ?? Math.min(...games.map((g) => g.createdAt));
  return now - from >= REMIND_AFTER_DAYS * DAY;
}
