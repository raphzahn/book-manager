import { beforeEach, describe, expect, it } from 'vitest';
import { createEntity, db } from './db';
import { createBook, deleteBook, getBook, setOwned } from './books';
import {
  addToSeries,
  createSeries,
  deleteSeries,
  findOrCreateSeries,
  getSeries,
  getSeriesOfBook,
  importVolumes,
  listSeries,
  removeFromSeries,
  updateSeries,
} from './series';
import type { SeriesInput } from '../domain/seriesForm';
import type { BookInput } from '../domain/bookForm';
import type { SeriesEntry } from './types';

const seriesInput = (overrides: Partial<SeriesInput> = {}): SeriesInput => ({
  name: 'Die Nebelgeborenen',
  authors: ['Brandon Sanderson'],
  totalVolumes: null,
  status: 'unknown',
  notes: '',
  ...overrides,
});

const book = (title: string, owned = true): BookInput => ({
  title, authors: [], year: null, isbn: null, publisher: '', format: '', owned, notes: '',
});

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('createSeries / getSeries', () => {
  it('legt eine Serie an und liefert sie mit leerem Fortschritt', async () => {
    const id = await createSeries(seriesInput({ totalVolumes: 3, status: 'completed', notes: 'Mistborn' }));
    const series = await getSeries(id);
    expect(series).toMatchObject({
      id, name: 'Die Nebelgeborenen', authors: ['Brandon Sanderson'], totalVolumes: 3, status: 'completed', notes: 'Mistborn',
    });
    expect(series!.progress).toMatchObject({ owned: 0, total: 3, missingNumbers: [1, 2, 3] });
  });

  it('liefert undefined für unbekannte und gelöschte Serien', async () => {
    expect(await getSeries('gibt-es-nicht')).toBeUndefined();
    const id = await createSeries(seriesInput());
    await deleteSeries(id);
    expect(await getSeries(id)).toBeUndefined();
  });
});

describe('addToSeries', () => {
  it('ordnet Bücher mit Bandnummer zu und berechnet den Fortschritt', async () => {
    const id = await createSeries(seriesInput({ totalVolumes: 3 }));
    await addToSeries(id, await createBook(book('Kinder des Nebels')), '1');
    await addToSeries(id, await createBook(book('Krieger des Feuers', false)), 'Band 2');
    const { progress } = (await getSeries(id))!;
    expect(progress.slots.map((s) => [s.label, s.state, s.volumes[0]?.book.title])).toEqual([
      ['Bd. 1', 'owned', 'Kinder des Nebels'],
      ['Bd. 2', 'missing', 'Krieger des Feuers'],
      ['Bd. 3', 'gap', undefined],
    ]);
    expect(progress.owned).toBe(1);
  });

  it('speichert Rohtext und Zahl der Bandangabe', async () => {
    const id = await createSeries(seriesInput());
    const workId = await createBook(book('Novelle'));
    await addToSeries(id, workId, '  Bd. 2,5 ');
    const [entry] = await db.seriesEntries.toArray();
    expect(entry).toMatchObject({ volumeNumber: 2.5, volumeLabel: 'Bd. 2,5' });
  });

  it('erlaubt Bücher ohne Bandnummer', async () => {
    const id = await createSeries(seriesInput());
    await addToSeries(id, await createBook(book('Atlas')), '');
    expect((await getSeries(id))!.progress.slots[0]).toMatchObject({ label: 'ohne Nr.', state: 'owned' });
  });

  it('ändert nur die Bandnummer, wenn das Buch schon zugeordnet ist', async () => {
    const id = await createSeries(seriesInput());
    const workId = await createBook(book('Held aller Zeiten'));
    await addToSeries(id, workId, '2');
    await addToSeries(id, workId, '3');
    const entries = await db.seriesEntries.toArray();
    expect(entries).toHaveLength(1);
    expect(entries[0]!.volumeNumber).toBe(3);
  });

  it('ordnet ein Buch zwei Serien zu (Haupt- und Unterserie)', async () => {
    const main = await createSeries(seriesInput({ name: 'Die Nebelgeborenen' }));
    const sub = await createSeries(seriesInput({ name: 'Wax und Wayne' }));
    const workId = await createBook(book('Hüter des Gesetzes'));
    await addToSeries(main, workId, '4');
    await addToSeries(sub, workId, '1');
    expect((await getSeriesOfBook(workId)).map((l) => `${l.seriesName} ${l.volumeNumber}`)).toEqual([
      'Die Nebelgeborenen 4',
      'Wax und Wayne 1',
    ]);
  });

  it('legt nach einem Entfernen eine neue Zuordnung an', async () => {
    const id = await createSeries(seriesInput());
    const workId = await createBook(book('A'));
    await addToSeries(id, workId, '1');
    const [entry] = await db.seriesEntries.toArray();
    await removeFromSeries(entry!.id);
    await addToSeries(id, workId, '2');
    expect((await getSeries(id))!.progress.slots.map((s) => s.label)).toEqual(['Bd. 1', 'Bd. 2']);
  });
});

describe('Fortschritt reagiert auf Bücher', () => {
  it('zählt einen Band als vorhanden, sobald das Buch als vorhanden markiert wird', async () => {
    const id = await createSeries(seriesInput());
    const workId = await createBook(book('Bänder der Trauer', false));
    await addToSeries(id, workId, '6');
    expect((await getSeries(id))!.progress.owned).toBe(0);
    await setOwned(workId, true);
    expect((await getSeries(id))!.progress.owned).toBe(1);
  });

  it('ignoriert gelöschte Bücher', async () => {
    const id = await createSeries(seriesInput());
    const workId = await createBook(book('Weg'));
    await addToSeries(id, workId, '1');
    await deleteBook(workId);
    expect((await getSeries(id))!.progress.slots).toEqual([]);
  });

  it('ignoriert Zuordnungen zu Büchern, die nicht (mehr) existieren', async () => {
    const id = await createSeries(seriesInput());
    await db.seriesEntries.add(createEntity<SeriesEntry>({ seriesId: id, workId: 'verwaist', volumeNumber: 1, volumeLabel: '1' }));
    expect((await getSeries(id))!.progress.total).toBe(0);
  });
});

describe('listSeries', () => {
  it('listet Serien alphabetisch mit Fortschritt und ohne gelöschte', async () => {
    const wax = await createSeries(seriesInput({ name: 'Wax und Wayne', totalVolumes: 4 }));
    await createSeries(seriesInput({ name: 'die Nebelgeborenen' }));
    await deleteSeries(await createSeries(seriesInput({ name: 'Alt' })));
    await addToSeries(wax, await createBook(book('Hüter des Gesetzes')), '1');
    const list = await listSeries();
    expect(list.map((s) => [s.name, s.progress.owned, s.progress.total])).toEqual([
      ['die Nebelgeborenen', 0, 0],
      ['Wax und Wayne', 1, 4],
    ]);
  });
});

describe('updateSeries', () => {
  it('ändert die Angaben einer Serie', async () => {
    const id = await createSeries(seriesInput());
    await updateSeries(id, seriesInput({ name: 'Mistborn', totalVolumes: 7, status: 'completed' }));
    expect(await getSeries(id)).toMatchObject({ name: 'Mistborn', totalVolumes: 7, status: 'completed' });
  });

  it('wirft einen Fehler für unbekannte oder gelöschte Serien', async () => {
    await expect(updateSeries('gibt-es-nicht', seriesInput())).rejects.toThrow('nicht gefunden');
    const id = await createSeries(seriesInput());
    await deleteSeries(id);
    await expect(updateSeries(id, seriesInput())).rejects.toThrow('nicht gefunden');
  });
});

describe('deleteSeries', () => {
  it('löscht Serie und Zuordnungen, die Bücher bleiben', async () => {
    const id = await createSeries(seriesInput());
    const workId = await createBook(book('Kinder des Nebels'));
    await addToSeries(id, workId, '1');
    await deleteSeries(id);
    expect((await db.seriesEntries.toArray())[0]!.deletedAt).not.toBeNull();
    expect((await db.works.get(workId))!.deletedAt).toBeNull();
    expect(await getSeriesOfBook(workId)).toEqual([]);
  });
});

describe('getSeriesOfBook / removeFromSeries', () => {
  it('liefert nichts für Bücher ohne Serie', async () => {
    expect(await getSeriesOfBook(await createBook(book('Der Marsianer')))).toEqual([]);
  });

  it('entfernt eine Zuordnung, Buch und Serie bleiben', async () => {
    const id = await createSeries(seriesInput());
    const workId = await createBook(book('A'));
    await addToSeries(id, workId, '1');
    const [link] = await getSeriesOfBook(workId);
    expect(link).toMatchObject({ seriesId: id, seriesName: 'Die Nebelgeborenen', volumeNumber: 1, volumeLabel: '1' });
    await removeFromSeries(link!.entryId);
    expect(await getSeriesOfBook(workId)).toEqual([]);
    expect(await getSeries(id)).toBeDefined();
  });

  it('ignoriert Zuordnungen zu gelöschten Serien', async () => {
    const workId = await createBook(book('A'));
    const id = await createSeries(seriesInput());
    await addToSeries(id, workId, '1');
    await db.series.update(id, { deletedAt: new Date().toISOString() });
    expect(await getSeriesOfBook(workId)).toEqual([]);
  });
});

describe('findOrCreateSeries', () => {
  it('findet eine bestehende Serie unabhängig von Gross-/Kleinschreibung und Umlaut-Form', async () => {
    const id = await createSeries(seriesInput({ name: 'Die Nebelgeborenen' }));
    expect(await findOrCreateSeries('die nebelgeborenen')).toBe(id);
    expect(await findOrCreateSeries('  Die Nebelgeborenen ')).toBe(id);
    const hueter = await createSeries(seriesInput({ name: 'Hüter' }));
    expect(await findOrCreateSeries('Hu\u0308ter')).toBe(hueter);
    expect(await listSeries()).toHaveLength(2);
  });

  it('legt eine neue Serie mit Autoren an, wenn keine passt', async () => {
    const id = await findOrCreateSeries('Wax und Wayne', ['Brandon Sanderson']);
    expect(await getSeries(id)).toMatchObject({ name: 'Wax und Wayne', authors: ['Brandon Sanderson'], status: 'unknown', totalVolumes: null });
  });

  it('ignoriert gelöschte Serien und legt eine neue an', async () => {
    const old = await createSeries(seriesInput({ name: 'Alt' }));
    await deleteSeries(old);
    const id = await findOrCreateSeries('Alt');
    expect(id).not.toBe(old);
    expect(await findOrCreateSeries('Alt', [])).toBe(id);
    expect((await getSeries(id))!.authors).toEqual([]);
  });
});

describe('importVolumes', () => {
  it('legt Bände als gesuchte Bücher mit Autoren, Jahr und Quelle an und ordnet sie zu', async () => {
    const id = await createSeries(seriesInput());
    await importVolumes(id, ['Brandon Sanderson'], [
      { title: 'Kinder des Nebels', volumeLabel: '1', year: 2006 },
      { title: 'Krieger des Feuers', volumeLabel: '2', year: null },
    ]);
    const series = (await getSeries(id))!;
    expect(series.progress.slots.map((s) => `${s.label} ${s.state} ${s.volumes[0]?.book.title}`)).toEqual([
      'Bd. 1 missing Kinder des Nebels',
      'Bd. 2 missing Krieger des Feuers',
    ]);
    const book = (await getBook(series.progress.slots[0]!.volumes[0]!.book.id))!;
    expect(book).toMatchObject({ authors: ['Brandon Sanderson'], year: 2006, owned: false, isbns: [] });
    expect((await db.editions.toArray()).map((e) => e.source)).toEqual(['inventaire', 'inventaire']);
  });

  it('legt bei einem Fehler gar nichts an', async () => {
    const id = await createSeries(seriesInput());
    const add = db.seriesEntries.add.bind(db.seriesEntries);
    let calls = 0;
    db.seriesEntries.add = ((...args: Parameters<typeof add>) => (++calls === 2 ? Promise.reject(new Error('voll')) : add(...args))) as typeof add;
    try {
      await expect(importVolumes(id, [], [{ title: 'A', volumeLabel: '1', year: null }, { title: 'B', volumeLabel: '2', year: null }])).rejects.toThrow('voll');
    } finally {
      db.seriesEntries.add = add;
    }
    expect(await db.works.count()).toBe(0);
    expect(await db.seriesEntries.count()).toBe(0);
  });

  it('tut nichts bei einer leeren Liste', async () => {
    const id = await createSeries(seriesInput());
    await importVolumes(id, [], []);
    expect(await db.works.count()).toBe(0);
  });
});
