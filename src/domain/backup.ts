// Backup-Datei (.bookbackup): JSON mit allen Datensätzen der App.
// Reine Funktionen ohne Datenbank und ohne Browser-APIs.

import type { Copy, Edition, Series, SeriesEntry, Work } from '../db/types';

/** Kennung im Inhalt, damit fremde JSON-Dateien zuverlässig erkannt werden (unabhängig von der Endung) */
export const BACKUP_FORMAT = 'book-manager-backup';
/** Version des Dateiformats; ältere Formate muss jede neue App lesen können */
export const BACKUP_VERSION = 1;
export const BACKUP_EXTENSION = '.bookbackup';

export interface BackupData {
  series: Series[];
  works: Work[];
  seriesEntries: SeriesEntry[];
  editions: Edition[];
  copies: Copy[];
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  appVersion: string;
  createdAt: string;
  data: BackupData;
}

export interface BackupSummary {
  /** Nicht gelöschte Bücher */
  books: number;
  /** Nicht gelöschte Serien */
  series: number;
  createdAt: string;
}

export type ParseBackupResult = { ok: true; backup: BackupFile; summary: BackupSummary } | { ok: false; error: string };

const TABLES = ['series', 'works', 'seriesEntries', 'editions', 'copies'] as const;

/** Pflichtfelder (Name → erwarteter Typ) je Tabelle; zusätzliche Felder werden übernommen */
const REQUIRED: Record<(typeof TABLES)[number], Record<string, 'string' | 'array'>> = {
  series: { name: 'string', authors: 'array' },
  works: { title: 'string', authors: 'array' },
  seriesEntries: { seriesId: 'string', workId: 'string', volumeLabel: 'string' },
  editions: { workId: 'string', source: 'string' },
  copies: { editionId: 'string' },
};

export function createBackup(data: BackupData, appVersion: string, now: Date = new Date()): BackupFile {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, appVersion, createdAt: now.toISOString(), data };
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 1);
}

/** z. B. «buecher-2026-11-29.bookbackup» (lokales Datum) */
export function backupFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `buecher-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}${BACKUP_EXTENSION}`;
}

export function summarizeBackup(backup: BackupFile): BackupSummary {
  const active = (rows: { deletedAt: string | null }[]) => rows.filter((r) => r.deletedAt === null).length;
  return { books: active(backup.data.works), series: active(backup.data.series), createdAt: backup.createdAt };
}

const fail = (error: string): ParseBackupResult => ({ ok: false, error });
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Liest und prüft eine Backup-Datei. Es wird nichts verändert, solange das Ergebnis nicht ok ist. */
export function parseBackup(text: string): ParseBackupResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail('Die Datei ist kein Backup dieser App (kein gültiges Format).');
  }
  if (!isObject(json) || json.format !== BACKUP_FORMAT) {
    return fail('Die Datei ist kein Backup dieser App.');
  }
  if (typeof json.version !== 'number' || !Number.isInteger(json.version) || json.version < 1) {
    return fail('Das Backup ist beschädigt (unbekannte Formatversion).');
  }
  if (json.version > BACKUP_VERSION) {
    return fail('Das Backup stammt aus einer neueren Version der App. Bitte zuerst die App aktualisieren.');
  }
  if (typeof json.createdAt !== 'string' || Number.isNaN(Date.parse(json.createdAt)) || !isObject(json.data)) {
    return fail('Das Backup ist beschädigt (Angaben fehlen).');
  }

  const data = json.data;
  for (const table of TABLES) {
    const rows = data[table];
    if (!Array.isArray(rows)) return fail('Das Backup ist beschädigt (Daten fehlen).');
    const ids = new Set<string>();
    for (const row of rows) {
      if (!isObject(row) || typeof row.id !== 'string' || !row.id || typeof row.updatedAt !== 'string') {
        return fail('Das Backup ist beschädigt (ungültiger Eintrag).');
      }
      if (!(row.deletedAt === null || typeof row.deletedAt === 'string')) {
        return fail('Das Backup ist beschädigt (ungültiger Eintrag).');
      }
      for (const [field, type] of Object.entries(REQUIRED[table])) {
        const value = row[field];
        if (type === 'string' ? typeof value !== 'string' : !Array.isArray(value)) {
          return fail('Das Backup ist beschädigt (ungültiger Eintrag).');
        }
      }
      if (ids.has(row.id)) return fail('Das Backup ist beschädigt (doppelte Einträge).');
      ids.add(row.id);
    }
  }

  const backup = json as unknown as BackupFile;
  return { ok: true, backup, summary: summarizeBackup(backup) };
}
