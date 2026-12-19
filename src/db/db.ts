import { Dexie, type EntityTable } from 'dexie';
import { CHANNEL, STABLE_DB_NAME, dbNameFor } from '../lib/channel';
import type { BaseEntity, Copy, Edition, Series, SeriesEntry, Work } from './types';

export class BookDatabase extends Dexie {
  series!: EntityTable<Series, 'id'>;
  works!: EntityTable<Work, 'id'>;
  seriesEntries!: EntityTable<SeriesEntry, 'id'>;
  editions!: EntityTable<Edition, 'id'>;
  copies!: EntityTable<Copy, 'id'>;

  constructor(name = STABLE_DB_NAME) {
    super(name);

    // Schema v1. Nur indizierte Felder stehen hier, alle anderen werden trotzdem gespeichert.
    // Änderungen immer als neue Version (this.version(2)…) hinzufügen, nie v1 ändern.
    this.version(1).stores({
      series: 'id, name, updatedAt',
      works: 'id, title, *authors, updatedAt',
      seriesEntries: 'id, seriesId, workId, [seriesId+volumeNumber], updatedAt',
      editions: 'id, workId, isbn13, updatedAt',
      copies: 'id, editionId, updatedAt',
    });

    // updatedAt bei jeder Änderung automatisch setzen (wichtig für den späteren Sync)
    for (const table of this.tables) {
      table.hook('updating', (mods) => {
        if ('updatedAt' in mods) return undefined;
        return { updatedAt: new Date().toISOString() };
      });
    }
  }
}

// Die Beta hat ihre eigene Datenbank, damit sie die Daten der stabilen Version nie verändert
export const db = new BookDatabase(dbNameFor(CHANNEL));

type NewEntity<T extends BaseEntity> = Omit<T, keyof BaseEntity>;

/** Erzeugt einen neuen Datensatz mit UUID und Zeitstempeln */
export function createEntity<T extends BaseEntity>(data: NewEntity<T>): T {
  const now = new Date().toISOString();
  return { ...data, id: crypto.randomUUID(), createdAt: now, updatedAt: now, deletedAt: null } as T;
}

/** Nur nicht gelöschte Einträge */
export const isActive = (e: BaseEntity) => e.deletedAt === null;

/**
 * Löscht ALLE Daten endgültig (alle Tabellen leeren, kein Soft-Delete).
 * Nur nach ausdrücklicher Bestätigung durch den Benutzer aufrufen.
 */
export async function clearAllData(database: BookDatabase = db): Promise<void> {
  await database.transaction('rw', database.tables, async () => {
    await Promise.all(database.tables.map((table) => table.clear()));
  });
}
