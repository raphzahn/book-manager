import { afterEach, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { BookDatabase, createEntity } from './db';
import { exportAllData } from './backup';
import { copyFromStable, readStableData, stableSummary } from './channelCopy';
import type { Series, Work } from './types';

// Eigene Namen pro Test, damit sich die Datenbanken nicht in die Quere kommen
let n = 0;
const opened: Dexie[] = [];
function names() {
  n += 1;
  return { stable: `stabil-${n}`, beta: `beta-${n}` };
}
function open(name: string) {
  const database = new BookDatabase(name);
  opened.push(database);
  return database;
}

afterEach(async () => {
  for (const database of opened.splice(0)) database.close();
});

const work = (title: string, deleted = false) =>
  ({ ...createEntity<Work>({ title, authors: ['A'], year: null, notes: '' }), deletedAt: deleted ? '2026-12-01T00:00:00.000Z' : null }) as Work;
const series = (name: string) => createEntity<Series>({ name, authors: [], totalVolumes: null, status: 'ongoing', notes: '' });

async function stableWith(name: string, works: Work[], allSeries: Series[] = []) {
  const stable = open(name);
  await stable.works.bulkAdd(works);
  await stable.series.bulkAdd(allSeries);
  return stable;
}

describe('readStableData', () => {
  it('liefert null, wenn es keine stabile Datenbank gibt', async () => {
    expect(await readStableData(names().stable)).toBeNull();
  });

  it('liest alle Tabellen, auch gelöschte Einträge', async () => {
    const { stable } = names();
    await stableWith(stable, [work('Da'), work('Weg', true)], [series('Reihe')]);
    const data = await readStableData(stable);
    expect(data!.works.map((w) => w.title).sort()).toEqual(['Da', 'Weg']);
    expect(data!.series.map((s) => s.name)).toEqual(['Reihe']);
    expect(data!.seriesEntries).toEqual([]);
  });

  it('stellt die stabile Datenbank nicht auf ein anderes Schema um', async () => {
    const { stable } = names();
    const old = new Dexie(stable);
    old.version(1).stores({ series: 'id', works: 'id', seriesEntries: 'id', editions: 'id', copies: 'id' });
    await old.open();
    old.close();

    await readStableData(stable);

    const check = new Dexie(stable);
    await check.open();
    expect(check.verno).toBe(1);
    expect(check.table('works').schema.indexes).toEqual([]); // keine Indizes der App hinzugefügt
    check.close();
  });

  it('meldet eine unvollständige stabile Datenbank', async () => {
    const { stable } = names();
    const partial = new Dexie(stable);
    partial.version(1).stores({ works: 'id', series: 'id' });
    await partial.open();
    partial.close();
    await expect(readStableData(stable)).rejects.toThrow('unvollständig (seriesEntries, editions, copies)');
  });
});

describe('stableSummary', () => {
  it('zählt nur nicht gelöschte Bücher und Serien', async () => {
    const { stable } = names();
    await stableWith(stable, [work('A'), work('B'), work('C', true)], [series('S')]);
    expect(await stableSummary(stable)).toEqual({ books: 2, series: 1 });
  });

  it('meldet 0, wenn es keine stabile Datenbank gibt', async () => {
    expect(await stableSummary(names().stable)).toEqual({ books: 0, series: 0 });
  });
});

describe('copyFromStable', () => {
  it('kopiert die ganze Sammlung in die Beta', async () => {
    const { stable, beta } = names();
    const source = await stableWith(stable, [work('Kinder des Nebels'), work('Gelöscht', true)], [series('Die Nebelgeborenen')]);
    const target = open(beta);

    expect(await copyFromStable(target, stable)).toEqual({ books: 1, series: 1 });
    expect(await exportAllData(target)).toEqual(await exportAllData(source));
  });

  it('ersetzt die bisherigen Daten der Beta', async () => {
    const { stable, beta } = names();
    await stableWith(stable, [work('Aus Stabil')]);
    const target = open(beta);
    await target.works.add(work('Nur in der Beta'));

    await copyFromStable(target, stable);
    expect((await target.works.toArray()).map((w) => w.title)).toEqual(['Aus Stabil']);
  });

  it('verändert die stabile Version nicht', async () => {
    const { stable, beta } = names();
    const source = await stableWith(stable, [work('Bleibt')]);
    const before = await exportAllData(source);
    const target = open(beta);

    await copyFromStable(target, stable);
    await target.works.add(work('Neu in der Beta'));

    expect(await exportAllData(source)).toEqual(before);
  });

  it('ändert nichts, wenn es keine stabile Datenbank gibt', async () => {
    const { stable, beta } = names();
    const target = open(beta);
    await target.works.add(work('Bleibt'));
    expect(await copyFromStable(target, stable)).toBeNull();
    expect(await target.works.count()).toBe(1);
  });

  it('übernimmt keine beschädigten Daten und lässt die Beta unverändert', async () => {
    const { stable, beta } = names();
    const broken = { ...work('x'), title: undefined } as unknown as Work;
    await stableWith(stable, [broken]);
    const target = open(beta);
    await target.works.add(work('Bleibt'));

    await expect(copyFromStable(target, stable)).rejects.toThrow('Das Backup ist beschädigt (ungültiger Eintrag).');
    expect((await target.works.toArray()).map((w) => w.title)).toEqual(['Bleibt']);
  });

  it('weigert sich, die stabile Datenbank in sich selbst zu kopieren', async () => {
    const { stable } = names();
    const source = await stableWith(stable, [work('Bleibt')]);
    await expect(copyFromStable(source, stable)).rejects.toThrow('nicht in sich selbst');
    expect(await source.works.count()).toBe(1);
  });
});
