// Beta: Sammlung aus der stabilen Version übernehmen.
// Die stabile Datenbank wird nur gelesen. Sie wird ohne eigenes Schema geöffnet, damit eine neuere
// Beta sie nie auf ihren eigenen Aufbau umstellt (die stabile Version könnte sie sonst nicht mehr öffnen).

import { Dexie } from 'dexie';
import { db, isActive, type BookDatabase } from './db';
import { replaceAllData } from './backup';
import { STABLE_DB_NAME } from '../lib/channel';
import { createBackup, parseBackup, serializeBackup, type BackupData } from '../domain/backup';

const TABLES = ['series', 'works', 'seriesEntries', 'editions', 'copies'] as const;

export interface CollectionSummary {
  books: number;
  series: number;
}

/** Liest alle Daten der stabilen Version; null, wenn es dort keine Datenbank gibt */
export async function readStableData(name: string = STABLE_DB_NAME): Promise<BackupData | null> {
  if (!(await Dexie.exists(name))) return null;
  const source = new Dexie(name);
  await source.open();
  try {
    const missing = TABLES.filter((table) => !source.tables.some((t) => t.name === table));
    if (missing.length > 0) throw new Error(`Die Datenbank der stabilen Version ist unvollständig (${missing.join(', ')}).`);
    const [series, works, seriesEntries, editions, copies] = await Promise.all(TABLES.map((table) => source.table(table).toArray()));
    return { series, works, seriesEntries, editions, copies } as BackupData;
  } finally {
    source.close();
  }
}

/** Anzahl nicht gelöschter Bücher und Serien in der stabilen Version (0, wenn es keine gibt) */
export async function stableSummary(name: string = STABLE_DB_NAME): Promise<CollectionSummary> {
  const data = await readStableData(name);
  if (!data) return { books: 0, series: 0 };
  return { books: data.works.filter(isActive).length, series: data.series.filter(isActive).length };
}

/**
 * Ersetzt die Daten der Beta durch eine Kopie der stabilen Sammlung (alles in einer Transaktion).
 * Die Daten durchlaufen dieselbe Prüfung wie ein Backup, damit nichts Kaputtes übernommen wird.
 * Gibt null zurück, wenn es keine stabile Datenbank gibt; dann bleibt alles unverändert.
 */
export async function copyFromStable(target: BookDatabase = db, name: string = STABLE_DB_NAME): Promise<CollectionSummary | null> {
  if (target.name === name) throw new Error('Die stabile Version kann nicht in sich selbst kopiert werden.');
  const data = await readStableData(name);
  if (!data) return null;
  const parsed = parseBackup(serializeBackup(createBackup(data, __APP_VERSION__)));
  if (!parsed.ok) throw new Error(parsed.error);
  await replaceAllData(parsed.backup.data, target);
  return { books: parsed.summary.books, series: parsed.summary.series };
}
