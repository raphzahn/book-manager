import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BookDatabase, clearAllData, createEntity, isActive } from './db';
import type { Series, SeriesEntry, Work } from './types';

let db: BookDatabase;

beforeEach(() => {
  db = new BookDatabase(`test-${crypto.randomUUID()}`);
});

afterEach(async () => {
  await db.delete();
});

describe('createEntity', () => {
  it('setzt UUID, Zeitstempel und deletedAt', () => {
    const work = createEntity<Work>({ title: 'Kinder des Nebels', authors: ['Brandon Sanderson'], year: 2018, notes: '' });
    expect(work.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(work.createdAt).toBe(work.updatedAt);
    expect(work.deletedAt).toBeNull();
    expect(isActive(work)).toBe(true);
  });
});

describe('BookDatabase', () => {
  it('ordnet ein Buch zwei Serien zu', async () => {
    const work = createEntity<Work>({ title: 'Hüter des Gesetzes', authors: ['Brandon Sanderson'], year: 2023, notes: '' });
    const main = createEntity<Series>({ name: 'Die Nebelgeborenen', authors: ['Brandon Sanderson'], totalVolumes: 7, status: 'completed', notes: '' });
    const sub = createEntity<Series>({ name: 'Wax und Wayne', authors: ['Brandon Sanderson'], totalVolumes: 4, status: 'completed', notes: '' });

    await db.works.add(work);
    await db.series.bulkAdd([main, sub]);
    await db.seriesEntries.bulkAdd([
      createEntity<SeriesEntry>({ seriesId: main.id, workId: work.id, volumeNumber: 4, volumeLabel: '4' }),
      createEntity<SeriesEntry>({ seriesId: sub.id, workId: work.id, volumeNumber: 1, volumeLabel: '1' }),
    ]);

    const entries = await db.seriesEntries.where('workId').equals(work.id).toArray();
    expect(entries.map((e) => e.volumeNumber).sort()).toEqual([1, 4]);
  });

  it('sortiert Bände einer Serie nach Bandnummer', async () => {
    const series = createEntity<Series>({ name: 'Die Nebelgeborenen', authors: [], totalVolumes: null, status: 'unknown', notes: '' });
    await db.series.add(series);
    for (const n of [3, 1, 2.5, 2]) {
      await db.seriesEntries.add(createEntity<SeriesEntry>({ seriesId: series.id, workId: crypto.randomUUID(), volumeNumber: n, volumeLabel: String(n) }));
    }
    const sorted = await db.seriesEntries
      .where('[seriesId+volumeNumber]')
      .between([series.id, -Infinity], [series.id, Infinity])
      .toArray();
    expect(sorted.map((e) => e.volumeNumber)).toEqual([1, 2, 2.5, 3]);
  });

  it('aktualisiert updatedAt automatisch bei Änderungen', async () => {
    const work = createEntity<Work>({ title: 'Alt', authors: [], year: null, notes: '' });
    work.updatedAt = '2000-01-01T00:00:00.000Z';
    await db.works.add(work);
    await db.works.update(work.id, { title: 'Neu' });
    const updated = await db.works.get(work.id);
    expect(updated?.title).toBe('Neu');
    expect(updated!.updatedAt > '2000-01-01T00:00:00.000Z').toBe(true);
  });

  it('übernimmt ein explizit gesetztes updatedAt (z. B. beim späteren Sync)', async () => {
    const work = createEntity<Work>({ title: 'Alt', authors: [], year: null, notes: '' });
    await db.works.add(work);
    await db.works.update(work.id, { title: 'Neu', updatedAt: '2030-01-01T00:00:00.000Z' });
    expect((await db.works.get(work.id))!.updatedAt).toBe('2030-01-01T00:00:00.000Z');
  });

  it('findet Bücher über einen Autor (Multi-Entry-Index)', async () => {
    await db.works.bulkAdd([
      createEntity<Work>({ title: 'Der Marsianer', authors: ['Andy Weir'], year: 2015, notes: '' }),
      createEntity<Work>({ title: 'Der Hobbit', authors: ['J. R. R. Tolkien'], year: 2012, notes: '' }),
    ]);
    const result = await db.works.where('authors').equals('Andy Weir').toArray();
    expect(result.map((w) => w.title)).toEqual(['Der Marsianer']);
  });
});

describe('clearAllData', () => {
  it('leert alle Tabellen endgültig, auch gelöschte Einträge', async () => {
    const work = createEntity<Work>({ title: 'A', authors: [], year: null, notes: '' });
    work.deletedAt = new Date().toISOString();
    await db.works.add(work);
    await db.series.add(createEntity<Series>({ name: 'S', authors: [], totalVolumes: null, status: 'unknown', notes: '' }));
    await clearAllData(db);
    for (const table of db.tables) expect(await table.count()).toBe(0);
  });
});
