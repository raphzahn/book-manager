import { describe, expect, it } from 'vitest';
import { authorSortKey, filterByOwnership, isBookSort, isOwnershipFilter, sortBooks, type SortableBook } from './bookList';

const book = (title: string, o: Partial<SortableBook> = {}): SortableBook => ({
  title,
  authors: [],
  year: null,
  owned: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...o,
});
const titles = (books: SortableBook[]) => books.map((b) => b.title);

describe('authorSortKey', () => {
  it.each([
    [['J. R. R. Tolkien'], 'Tolkien'],
    [['Brandon Sanderson', 'Isaac Stewart'], 'Sanderson'],
    [['  Cornelia Funke  '], 'Funke'],
    [['Homer'], 'Homer'],
    [['', 'Michael Ende'], 'Ende'],
    [[], ''],
    [['   '], ''],
  ])('%j → «%s»', (authors, key) => {
    expect(authorSortKey(authors)).toBe(key);
  });
});

describe('sortBooks', () => {
  it('nach Titel: alphabetisch, Umlaute und Gross-/Kleinschreibung wie im Deutschen', () => {
    const books = [book('Zauberberg'), book('über Bücher'), book('Abenteuer'), book('Ölprinz')];
    expect(titles(sortBooks(books, 'title'))).toEqual(['Abenteuer', 'Ölprinz', 'über Bücher', 'Zauberberg']);
  });

  it('nach Titel: Zahlen in natürlicher Reihenfolge (Band 2 vor Band 10)', () => {
    expect(titles(sortBooks([book('Band 10'), book('Band 2'), book('Band 1')], 'title'))).toEqual(['Band 1', 'Band 2', 'Band 10']);
  });

  it('nach Autor: Nachname, gleiche Autoren nach Titel, ohne Autor am Ende', () => {
    const books = [
      book('Ohne Autor'),
      book('Momo', { authors: ['Michael Ende'] }),
      book('Tintenherz', { authors: ['Cornelia Funke'] }),
      book('Die unendliche Geschichte', { authors: ['Michael Ende'] }),
      book('Aaa ohne Autor', { authors: [''] }),
    ];
    expect(titles(sortBooks(books, 'author'))).toEqual(['Die unendliche Geschichte', 'Momo', 'Tintenherz', 'Aaa ohne Autor', 'Ohne Autor']);
  });

  it('nach Jahr: neueste zuerst, gleiches Jahr nach Titel, ohne Jahr am Ende', () => {
    const books = [book('Ohne Jahr'), book('Alt', { year: 1954 }), book('Neu B', { year: 2020 }), book('Neu A', { year: 2020 }), book('A ohne Jahr')];
    expect(titles(sortBooks(books, 'year'))).toEqual(['Neu A', 'Neu B', 'Alt', 'A ohne Jahr', 'Ohne Jahr']);
  });

  it('zuletzt erfasst: neueste Erfassung zuerst', () => {
    const books = [
      book('Erstes', { createdAt: '2026-01-01T10:00:00.000Z' }),
      book('Drittes', { createdAt: '2026-03-01T10:00:00.000Z' }),
      book('Zweites', { createdAt: '2026-02-01T10:00:00.000Z' }),
    ];
    expect(titles(sortBooks(books, 'recent'))).toEqual(['Drittes', 'Zweites', 'Erstes']);
  });

  it('verändert die übergebene Liste nicht', () => {
    const books = [book('B'), book('A')];
    sortBooks(books, 'title');
    expect(titles(books)).toEqual(['B', 'A']);
  });

  it('kommt mit einer leeren Liste zurecht', () => {
    expect(sortBooks([], 'author')).toEqual([]);
  });
});

describe('filterByOwnership', () => {
  const books = [book('Habe ich'), book('Fehlt', { owned: false }), book('Auch da')];

  it('«Alle» liefert die Liste unverändert', () => {
    expect(filterByOwnership(books, 'all')).toBe(books);
  });

  it('«Vorhanden» zeigt nur Bücher mit Exemplar', () => {
    expect(titles(filterByOwnership(books, 'owned'))).toEqual(['Habe ich', 'Auch da']);
  });

  it('«Gesucht» zeigt nur Bücher ohne Exemplar', () => {
    expect(titles(filterByOwnership(books, 'wanted'))).toEqual(['Fehlt']);
  });
});

describe('gültige Werte', () => {
  it.each(['title', 'author', 'year', 'recent'])('Sortierung «%s» ist gültig', (v) => expect(isBookSort(v)).toBe(true));
  it.each(['', 'titel', 'toString', 'constructor', null, 3])('Sortierung %j ist ungültig', (v) => expect(isBookSort(v)).toBe(false));
  it.each(['all', 'owned', 'wanted'])('Filter «%s» ist gültig', (v) => expect(isOwnershipFilter(v)).toBe(true));
  it.each(['', 'alle', 'hasOwnProperty', undefined])('Filter %j ist ungültig', (v) => expect(isOwnershipFilter(v)).toBe(false));
});
