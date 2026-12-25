import { beforeEach, describe, expect, it } from 'vitest';
import { createEntity, db } from './db';
import { createBook, deleteBook, findBooksByIsbn, getBook, listBooks, renameGenre, setOwned, setReadingStatus, updateBook } from './books';
import type { BookInput } from '../domain/bookForm';
import type { Edition, Series, SeriesEntry, Work } from './types';

const input = (overrides: Partial<BookInput> = {}): BookInput => ({
  title: 'Kinder des Nebels',
  authors: ['Brandon Sanderson'],
  year: 2018,
  isbn: '9783492704793',
  publisher: 'Piper',
  format: 'Taschenbuch',
  owned: true,
  notes: '',
  ...overrides,
});

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('createBook', () => {
  it('legt Buch, Hauptausgabe und Exemplar an', async () => {
    const id = await createBook(input());
    expect(await db.works.count()).toBe(1);
    expect(await db.editions.count()).toBe(1);
    expect(await db.copies.count()).toBe(1);
    expect(await getBook(id)).toEqual({
      id,
      title: 'Kinder des Nebels',
      authors: ['Brandon Sanderson'],
      year: 2018,
      isbns: ['9783492704793'],
      publisher: 'Piper',
      format: 'Taschenbuch',
      notes: '',
      owned: true,
      createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      readingStatus: 'unread',
      genre: '',
    });
  });

  it('legt kein Exemplar an, wenn das Buch nicht im Besitz ist', async () => {
    const id = await createBook(input({ owned: false }));
    expect(await db.copies.count()).toBe(0);
    expect((await getBook(id))!.owned).toBe(false);
  });

  it('speichert das Kaufdatum (heute) beim Exemplar', async () => {
    await createBook(input());
    const [copy] = await db.copies.toArray();
    expect(copy!.acquiredAt).toBe(new Date().toISOString().slice(0, 10));
  });

  it('merkt sich die Herkunft der Daten (Standard: von Hand)', async () => {
    await createBook(input({ isbn: '9783492704793' }), 'dnb');
    await createBook(input({ isbn: '9783453316911' }));
    expect((await db.editions.toArray()).map((e) => e.source).sort()).toEqual(['dnb', 'manual']);
  });

  it('erlaubt Bücher ohne ISBN', async () => {
    const id = await createBook(input({ isbn: null }));
    expect((await getBook(id))!.isbns).toEqual([]);
  });
});

describe('getBook', () => {
  it('liefert undefined für unbekannte IDs', async () => {
    expect(await getBook('gibt-es-nicht')).toBeUndefined();
  });

  it('liefert undefined für gelöschte Bücher', async () => {
    const id = await createBook(input());
    await deleteBook(id);
    expect(await getBook(id)).toBeUndefined();
  });

  it('nimmt bei mehreren Ausgaben die älteste als Hauptausgabe und listet alle ISBNs', async () => {
    const id = await createBook(input({ isbn: '9783492704793', publisher: 'Piper', format: 'Taschenbuch' }));
    const newer = createEntity<Edition>({
      workId: id, isbn13: '9783492070157', publisher: 'Piper HC', year: 2023, format: 'Hardcover', coverUrl: null, source: 'manual',
    });
    newer.createdAt = '2099-01-01T00:00:00.000Z';
    await db.editions.add(newer);
    expect(await getBook(id)).toMatchObject({
      isbns: ['9783492704793', '9783492070157'],
      publisher: 'Piper',
      format: 'Taschenbuch',
    });
  });

  it('kommt mit einem Buch ohne Ausgabe zurecht', async () => {
    const work = createEntity<Work>({ title: 'Nur Werk', authors: [], year: null, notes: '' });
    await db.works.add(work);
    expect(await getBook(work.id)).toMatchObject({ isbns: [], publisher: '', format: '', owned: false });
  });
});

describe('listBooks', () => {
  it('sortiert alphabetisch ohne Rücksicht auf Gross-/Kleinschreibung und Umlaute', async () => {
    await createBook(input({ title: 'Zeitdieb' }));
    await createBook(input({ title: 'ärger im Paradies' }));
    await createBook(input({ title: 'Der Hobbit' }));
    expect((await listBooks()).map((b) => b.title)).toEqual(['ärger im Paradies', 'Der Hobbit', 'Zeitdieb']);
  });

  it('lässt gelöschte Bücher weg und berechnet den Besitz pro Buch', async () => {
    const a = await createBook(input({ title: 'A', owned: true }));
    const b = await createBook(input({ title: 'B', owned: false }));
    const c = await createBook(input({ title: 'C' }));
    await deleteBook(c);
    const books = await listBooks();
    expect(books.map((x) => [x.id, x.owned])).toEqual([
      [a, true],
      [b, false],
    ]);
  });

  it('liefert eine leere Liste ohne Bücher', async () => {
    expect(await listBooks()).toEqual([]);
  });
});

describe('findBooksByIsbn', () => {
  it('findet Bücher mit derselben ISBN', async () => {
    const id = await createBook(input());
    expect((await findBooksByIsbn('9783492704793')).map((b) => b.id)).toEqual([id]);
  });

  it('schliesst das gerade bearbeitete Buch aus', async () => {
    const id = await createBook(input());
    expect(await findBooksByIsbn('9783492704793', id)).toEqual([]);
  });

  it('ignoriert gelöschte Bücher', async () => {
    const id = await createBook(input());
    await deleteBook(id);
    expect(await findBooksByIsbn('9783492704793')).toEqual([]);
  });

  it('ignoriert Ausgaben, deren Werk gelöscht wurde, auch wenn die Ausgabe noch aktiv ist', async () => {
    const work = createEntity<Work>({ title: 'Weg', authors: [], year: null, notes: '' });
    work.deletedAt = new Date().toISOString();
    await db.works.add(work);
    await db.editions.add(
      createEntity<Edition>({ workId: work.id, isbn13: '9783453316911', publisher: '', year: null, format: '', coverUrl: null, source: 'manual' }),
    );
    expect(await findBooksByIsbn('9783453316911')).toEqual([]);
  });

  it('liefert mehrere Treffer alphabetisch', async () => {
    await createBook(input({ title: 'Zweitexemplar' }));
    await createBook(input({ title: 'Erstexemplar' }));
    expect((await findBooksByIsbn('9783492704793')).map((b) => b.title)).toEqual(['Erstexemplar', 'Zweitexemplar']);
  });
});

describe('updateBook', () => {
  it('ändert Buch und Hauptausgabe', async () => {
    const id = await createBook(input());
    await updateBook(id, input({ title: 'Krieger des Feuers', isbn: '9783492705042', year: 2019, publisher: 'Piper TB', format: 'Hardcover', notes: 'Band 2' }));
    expect(await getBook(id)).toMatchObject({
      title: 'Krieger des Feuers',
      isbns: ['9783492705042'],
      year: 2019,
      publisher: 'Piper TB',
      format: 'Hardcover',
      notes: 'Band 2',
    });
    expect(await db.editions.count()).toBe(1);
  });

  it('entfernt den Besitz, wenn «besitze ich» abgewählt wird', async () => {
    const id = await createBook(input({ owned: true }));
    await updateBook(id, input({ owned: false }));
    expect((await getBook(id))!.owned).toBe(false);
  });

  it('legt eine Hauptausgabe an, falls keine existiert', async () => {
    const work = createEntity<Work>({ title: 'Ohne Ausgabe', authors: [], year: null, notes: '' });
    await db.works.add(work);
    await updateBook(work.id, input({ title: 'Ohne Ausgabe', isbn: '9783608939774', owned: false }));
    expect((await getBook(work.id))!.isbns).toEqual(['9783608939774']);
  });

  it('wirft einen Fehler für unbekannte oder gelöschte Bücher', async () => {
    await expect(updateBook('gibt-es-nicht', input())).rejects.toThrow('nicht gefunden');
    const id = await createBook(input());
    await deleteBook(id);
    await expect(updateBook(id, input())).rejects.toThrow('nicht gefunden');
  });
});

describe('setOwned', () => {
  it('legt beim Einschalten genau ein Exemplar an', async () => {
    const id = await createBook(input({ owned: false }));
    await setOwned(id, true);
    await setOwned(id, true);
    expect(await db.copies.count()).toBe(1);
    expect((await getBook(id))!.owned).toBe(true);
  });

  it('markiert beim Ausschalten alle Exemplare als gelöscht (bleiben für den Sync erhalten)', async () => {
    const id = await createBook(input({ owned: true }));
    await setOwned(id, false);
    expect(await db.copies.count()).toBe(1);
    expect((await db.copies.toArray())[0]!.deletedAt).not.toBeNull();
    expect((await getBook(id))!.owned).toBe(false);
  });

  it('tut nichts, wenn der Zustand schon stimmt', async () => {
    const id = await createBook(input({ owned: false }));
    await setOwned(id, false);
    expect(await db.copies.count()).toBe(0);
  });

  it('legt bei Bedarf auch eine Ausgabe an', async () => {
    const work = createEntity<Work>({ title: 'Nur Werk', authors: [], year: null, notes: '' });
    await db.works.add(work);
    await setOwned(work.id, true);
    expect(await db.editions.count()).toBe(1);
    expect((await getBook(work.id))!.owned).toBe(true);
  });
});

describe('deleteBook', () => {
  it('markiert Buch, Ausgaben, Exemplare und Serienzuordnungen als gelöscht', async () => {
    const id = await createBook(input());
    const series = createEntity<Series>({ name: 'Die Nebelgeborenen', authors: [], totalVolumes: null, status: 'unknown', notes: '' });
    await db.series.add(series);
    await db.seriesEntries.add(createEntity<SeriesEntry>({ seriesId: series.id, workId: id, volumeNumber: 1, volumeLabel: '1' }));

    await deleteBook(id);

    for (const table of [db.works, db.editions, db.copies, db.seriesEntries]) {
      const rows = await table.toArray();
      expect(rows).toHaveLength(1);
      expect(rows[0]!.deletedAt).not.toBeNull();
    }
    // Die Serie selbst bleibt bestehen
    expect((await db.series.get(series.id))!.deletedAt).toBeNull();
  });
});

describe('Lesestatus und Genre', () => {
  it('speichert Lesestatus und Genre beim Anlegen und Ändern', async () => {
    const id = await createBook(input({ readingStatus: 'reading', genre: 'Fantasy' }));
    expect(await getBook(id)).toMatchObject({ readingStatus: 'reading', genre: 'Fantasy' });
    await updateBook(id, input({ readingStatus: 'read', genre: 'Eigenes Genre' }));
    expect(await getBook(id)).toMatchObject({ readingStatus: 'read', genre: 'Eigenes Genre' });
  });

  it('setzt ohne Angabe «ungelesen» und kein Genre', async () => {
    const id = await createBook(input());
    expect(await db.works.get(id)).toMatchObject({ readingStatus: 'unread', genre: '' });
  });

  it('liest ältere Daten ohne die Felder als ungelesen ohne Genre', async () => {
    const work = createEntity<Work>({ title: 'Alt', authors: [], year: null, notes: '' });
    await db.works.add(work);
    expect(await getBook(work.id)).toMatchObject({ readingStatus: 'unread', genre: '' });
  });

  it('ändert mit setReadingStatus nur den Lesestatus', async () => {
    const id = await createBook(input({ genre: 'Roman' }));
    await setReadingStatus(id, 'read');
    expect(await getBook(id)).toMatchObject({ readingStatus: 'read', genre: 'Roman', title: 'Kinder des Nebels', owned: true });
  });
});

describe('renameGenre', () => {
  it('benennt das Genre bei allen passenden Büchern um, bereinigt den Namen und zählt', async () => {
    const a = await createBook(input({ title: 'A', isbn: null, genre: 'Fantsy' }));
    const b = await createBook(input({ title: 'B', isbn: null, genre: 'Fantsy' }));
    const c = await createBook(input({ title: 'C', isbn: null, genre: 'Roman' }));
    expect(await renameGenre('Fantsy', '  High   Fantasy ')).toBe(2);
    expect((await getBook(a))!.genre).toBe('High Fantasy');
    expect((await getBook(b))!.genre).toBe('High Fantasy');
    expect((await getBook(c))!.genre).toBe('Roman');
  });

  it('entfernt das Genre mit leerem Namen und lässt gelöschte Bücher unberührt', async () => {
    const a = await createBook(input({ title: 'A', isbn: null, genre: 'Roman' }));
    const gone = await createBook(input({ title: 'Weg', isbn: null, genre: 'Roman' }));
    await deleteBook(gone);
    expect(await renameGenre('Roman', '')).toBe(1);
    expect((await getBook(a))!.genre).toBe('');
    expect((await db.works.get(gone))!.genre).toBe('Roman');
  });

  it('ändert nichts, wenn kein Buch das Genre hat', async () => {
    expect(await renameGenre('Gibt es nicht', 'X')).toBe(0);
  });
});
