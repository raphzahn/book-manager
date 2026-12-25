import { describe, expect, it } from 'vitest';
import { EMPTY_FORM, GENRES, READING_STATUS_LABELS, parseAuthors, parseBookForm, toFormValues, type BookFormValues } from './bookForm';

const form = (overrides: Partial<BookFormValues>): BookFormValues => ({ ...EMPTY_FORM, ...overrides });

describe('parseAuthors', () => {
  it('trennt an Komma, Semikolon und Zeilenumbruch', () => {
    expect(parseAuthors('René Goscinny, Albert Uderzo; Jean-Yves Ferri\nDidier Conrad')).toEqual([
      'René Goscinny',
      'Albert Uderzo',
      'Jean-Yves Ferri',
      'Didier Conrad',
    ]);
  });

  it('entfernt leere Einträge, überzählige Leerzeichen und Duplikate', () => {
    expect(parseAuthors(' Andy   Weir ,, Andy Weir ; ')).toEqual(['Andy Weir']);
  });

  it('liefert eine leere Liste ohne Eingabe', () => {
    expect(parseAuthors('')).toEqual([]);
  });
});

describe('parseBookForm – gültige Eingaben', () => {
  it('bereinigt und wandelt alle Felder um', () => {
    const result = parseBookForm(
      form({
        title: '  Kinder   des Nebels ',
        authors: 'Brandon Sanderson',
        year: ' 2018 ',
        isbn: '978-3-492-70479-3',
        publisher: ' Piper ',
        format: 'Taschenbuch',
        owned: true,
        notes: ' vom Flohmarkt ',
        readingStatus: 'reading',
        genre: '  Science   Fantasy ',
      }),
    );
    expect(result).toEqual({
      ok: true,
      value: {
        title: 'Kinder des Nebels',
        authors: ['Brandon Sanderson'],
        year: 2018,
        isbn: '9783492704793',
        publisher: 'Piper',
        format: 'Taschenbuch',
        owned: true,
        notes: 'vom Flohmarkt',
        readingStatus: 'reading',
        genre: 'Science Fantasy',
      },
    });
  });

  it('akzeptiert ein Buch nur mit Titel (alles andere optional)', () => {
    const result = parseBookForm(form({ title: 'Der Hobbit', owned: false }));
    expect(result).toEqual({
      ok: true,
      value: { title: 'Der Hobbit', authors: [], year: null, isbn: null, publisher: '', format: '', owned: false, notes: '', readingStatus: 'unread', genre: '' },
    });
  });

  it('wandelt eine ISBN-10 in ISBN-13 um', () => {
    const result = parseBookForm(form({ title: 'HP', isbn: '3-551-55167-7' }));
    expect(result.ok && result.value.isbn).toBe('9783551551672');
  });

  it.each(['1450', '2027'])('akzeptiert das Grenzjahr %s', (year) => {
    expect(parseBookForm(form({ title: 'X', year }), 2026).ok).toBe(true);
  });
});

describe('parseBookForm – Fehler', () => {
  it('verlangt einen Titel', () => {
    expect(parseBookForm(form({ title: '   ' }))).toEqual({ ok: false, errors: { title: 'Bitte einen Titel eingeben.' } });
  });

  it.each(['18', '20188', '2O18', '18.5'])('lehnt «%s» als Jahr ab', (year) => {
    const result = parseBookForm(form({ title: 'X', year }));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors.year).toMatch(/vier Ziffern/);
  });

  it.each(['1449', '2028'])('lehnt das Jahr %s ausserhalb des Bereichs ab', (year) => {
    const result = parseBookForm(form({ title: 'X', year }), 2026);
    expect(!result.ok && result.errors.year).toBe('Das Jahr muss zwischen 1450 und 2027 liegen.');
  });

  it('meldet eine falsche Prüfziffer verständlich', () => {
    const result = parseBookForm(form({ title: 'X', isbn: '978-3-492-70479-4' }));
    expect(!result.ok && result.errors.isbn).toMatch(/Prüfziffer/);
  });

  it('meldet eine ISBN mit falscher Länge', () => {
    const result = parseBookForm(form({ title: 'X', isbn: '12345' }));
    expect(!result.ok && result.errors.isbn).toBe('Eine ISBN hat 10 oder 13 Stellen.');
  });

  it('sammelt mehrere Fehler gleichzeitig', () => {
    const result = parseBookForm(form({ title: '', year: 'abc', isbn: '1' }));
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual(['isbn', 'title', 'year']);
  });

  it('nutzt ohne Angabe das aktuelle Jahr als Obergrenze', () => {
    const next = new Date().getFullYear() + 1;
    expect(parseBookForm(form({ title: 'X', year: String(next) })).ok).toBe(true);
    expect(parseBookForm(form({ title: 'X', year: String(next + 1) })).ok).toBe(false);
  });
});

describe('Genre und Lesestatus', () => {
  it('übernimmt beides beim Vorbelegen zum Bearbeiten', () => {
    const values = toFormValues({ title: 'T', authors: [], year: null, isbns: [], publisher: '', format: '', owned: true, notes: '', readingStatus: 'read', genre: 'Roman' });
    expect(values).toMatchObject({ readingStatus: 'read', genre: 'Roman' });
  });

  it('startet ein leeres Formular als ungelesen ohne Genre', () => {
    expect(EMPTY_FORM).toMatchObject({ readingStatus: 'unread', genre: '' });
  });

  it('hat sechs feste Genres und deutsche Bezeichnungen für den Lesestatus', () => {
    expect(GENRES).toHaveLength(6);
    expect(READING_STATUS_LABELS).toEqual({ unread: 'Ungelesen', reading: 'Am Lesen', read: 'Gelesen' });
  });
});
