import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { exportAllData, replaceAllData } from './backup';
import { createBook, deleteBook, listBooks } from './books';
import { addToSeries, createSeries, listSeries } from './series';
import type { BackupData } from '../domain/backup';

const book = (title: string) => ({ title, authors: [], year: null, isbn: null, publisher: '', format: '', owned: true, notes: '' });

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('exportAllData / replaceAllData', () => {
  it('exportiert alle Tabellen inklusive gelöschter Einträge', async () => {
    const id = await createSeries({ name: 'Serie', authors: [], totalVolumes: null, status: 'unknown', notes: '' });
    await addToSeries(id, await createBook(book('Behalten')), '1');
    await deleteBook(await createBook(book('Gelöscht')));
    const data = await exportAllData();
    expect(data.series).toHaveLength(1);
    expect(data.works).toHaveLength(2);
    expect(data.works.filter((w) => w.deletedAt !== null)).toHaveLength(1);
    expect(data.seriesEntries).toHaveLength(1);
    expect(data.editions).toHaveLength(2);
    expect(data.copies).toHaveLength(2);
  });

  it('stellt einen exportierten Stand exakt wieder her und ersetzt den bisherigen', async () => {
    const id = await createSeries({ name: 'Die Nebelgeborenen', authors: [], totalVolumes: 7, status: 'completed', notes: '' });
    await addToSeries(id, await createBook(book('Kinder des Nebels')), '1');
    const saved = await exportAllData();

    await Promise.all(db.tables.map((t) => t.clear()));
    await createBook(book('Später erfasst'));

    await replaceAllData(saved);
    expect(await exportAllData()).toEqual(saved);
    expect((await listBooks()).map((b) => b.title)).toEqual(['Kinder des Nebels']);
    expect((await listSeries())[0]!.progress.owned).toBe(1);
  });

  it('lässt den bisherigen Stand unverändert, wenn das Ersetzen scheitert', async () => {
    await createBook(book('Bisher'));
    const before = await exportAllData();
    const broken = (await exportAllData()) as BackupData;
    broken.works = [...broken.works, broken.works[0]!]; // doppelte ID → Datenbank lehnt ab
    await expect(replaceAllData(broken)).rejects.toThrow();
    expect(await exportAllData()).toEqual(before);
  });

  it('kann mit einem leeren Backup alles leeren', async () => {
    await createBook(book('Weg'));
    await replaceAllData({ series: [], works: [], seriesEntries: [], editions: [], copies: [] });
    for (const table of db.tables) expect(await table.count()).toBe(0);
  });
});
