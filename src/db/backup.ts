// Backup: alle Datensätze lesen und den gesamten Stand ersetzen

import { db, type BookDatabase } from './db';
import type { BackupData } from '../domain/backup';

/** Liest alle Datensätze, auch gelöschte (wichtig für einen späteren Sync) */
export async function exportAllData(database: BookDatabase = db): Promise<BackupData> {
  const [series, works, seriesEntries, editions, copies] = await Promise.all([
    database.series.toArray(),
    database.works.toArray(),
    database.seriesEntries.toArray(),
    database.editions.toArray(),
    database.copies.toArray(),
  ]);
  return { series, works, seriesEntries, editions, copies };
}

/**
 * Ersetzt den gesamten Stand durch die Daten aus dem Backup – in einer einzigen Transaktion:
 * Schlägt etwas fehl, bleibt der bisherige Stand vollständig erhalten.
 */
export async function replaceAllData(data: BackupData, database: BookDatabase = db): Promise<void> {
  await database.transaction('rw', database.tables, async () => {
    await Promise.all(database.tables.map((table) => table.clear()));
    await database.series.bulkAdd(data.series);
    await database.works.bulkAdd(data.works);
    await database.seriesEntries.bulkAdd(data.seriesEntries);
    await database.editions.bulkAdd(data.editions);
    await database.copies.bulkAdd(data.copies);
  });
}
