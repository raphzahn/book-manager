// Backup-Datei speichern (Download), teilen (z. B. Google Drive) und das Datum des letzten Backups merken

import { CHANNEL, storageKey } from './channel';

const LAST_BACKUP_KEY = storageKey('last-backup-at', CHANNEL);

export function makeBackupFile(text: string, fileName: string): File {
  return new File([text], fileName, { type: 'application/json' });
}

/** Speichert die Datei über einen Download (landet z. B. im Ordner «Downloads») */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Kann der Browser diese Datei über das Teilen-Menü weitergeben? */
export function canShareFile(file: File): boolean {
  return typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] }) === true;
}

export type ShareOutcome = 'shared' | 'cancelled' | 'failed';

/** Öffnet das Teilen-Menü des Geräts (z. B. Google Drive, Mail) */
export async function shareFile(file: File): Promise<ShareOutcome> {
  try {
    await navigator.share({ files: [file], title: file.name });
    return 'shared';
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

export function rememberBackup(date: Date = new Date()): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, date.toISOString());
  } catch {
    // Ohne Speicher fehlt nur der Hinweis auf das letzte Backup
  }
}

export function lastBackupDate(): Date | null {
  try {
    const value = localStorage.getItem(LAST_BACKUP_KEY);
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

/** Tage seit dem letzten Backup (abgerundet) */
export function daysSince(date: Date, now: Date = new Date()): number {
  return Math.floor((now.getTime() - date.getTime()) / 86_400_000);
}
