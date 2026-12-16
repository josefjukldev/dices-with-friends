import { exportAll } from '../storage/backup';
import { downloadBlob } from '../platform/share';
import { useSettings } from '../state/settingsStore';

/** Saves the whole archive to a file and remembers when, so the backup reminder stays quiet. */
export async function exportBackupFile(excludeLocation: boolean): Promise<void> {
  downloadBlob(await exportAll({ excludeLocation }), `dices-with-friends-${new Date().toISOString().slice(0, 10)}.json`);
  await useSettings.getState().update({ lastExportAt: Date.now(), backupSnoozeUntil: undefined });
}
