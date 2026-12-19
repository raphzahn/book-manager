// @vitest-environment jsdom
// Bücherliste: sortieren, nach Besitz filtern, Wahl merken
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderApp, resetDb } from '../test/render';
import { createBook } from '../db/books';
import { db } from '../db/db';
import { BOOK_LIST_PREFS_KEY } from '../lib/bookListPrefs';
import type { BookInput } from '../domain/bookForm';

const book = (overrides: Partial<BookInput> = {}): BookInput => ({
  title: 'Kinder des Nebels',
  authors: ['Brandon Sanderson'],
  year: 2018,
  isbn: null,
  publisher: '',
  format: '',
  owned: true,
  notes: '',
  ...overrides,
});

const main = () => within(screen.getByRole('main'));
const listTitles = () =>
  main()
    .queryAllByRole('listitem')
    .map((li) => li.querySelector('span span')?.textContent);
const filterButton = (name: RegExp) => main().getByRole('button', { name });

/** Legt ein Buch mit festem Erfassungszeitpunkt an */
async function addBook(input: Partial<BookInput>, createdAt: string) {
  const id = await createBook(book(input));
  await db.works.update(id, { createdAt });
}

beforeEach(async () => {
  await resetDb();
  localStorage.clear();
  await addBook({ title: 'Momo', authors: ['Michael Ende'], year: 1973 }, '2026-03-01T00:00:00.000Z');
  await addBook({ title: 'Der Hobbit', authors: ['J. R. R. Tolkien'], year: 1937, owned: false }, '2026-01-01T00:00:00.000Z');
  await addBook({ title: 'Tintenherz', authors: ['Cornelia Funke'], year: 2003 }, '2026-02-01T00:00:00.000Z');
  await addBook({ title: 'Ohne Angaben', authors: [], year: null, owned: false }, '2026-04-01T00:00:00.000Z');
});

/** Öffnet die Liste und wartet, bis die Bücher geladen sind */
async function openList(path = '/buecher') {
  const view = renderApp(path);
  await main().findByRole('combobox', { name: 'Sortieren' });
  return view;
}

describe('Bücherliste sortieren', () => {
  it('sortiert ohne Wahl nach Titel', async () => {
    await openList();
    expect(main().getByRole('combobox', { name: 'Sortieren' })).toHaveValue('title');
    expect(listTitles()).toEqual(['Der Hobbit', 'Momo', 'Ohne Angaben', 'Tintenherz']);
  });

  it.each([
    ['Autor', ['Momo', 'Tintenherz', 'Der Hobbit', 'Ohne Angaben']],
    ['Jahr (neueste zuerst)', ['Tintenherz', 'Momo', 'Der Hobbit', 'Ohne Angaben']],
    ['Zuletzt erfasst', ['Ohne Angaben', 'Momo', 'Tintenherz', 'Der Hobbit']],
    ['Titel', ['Der Hobbit', 'Momo', 'Ohne Angaben', 'Tintenherz']],
  ])('sortiert nach «%s»', async (label, expected) => {
    const { user } = await openList();
    await user.selectOptions(main().getByRole('combobox', { name: 'Sortieren' }), label);
    expect(listTitles()).toEqual(expected);
  });
});

describe('Bücherliste filtern', () => {
  it('zeigt die Anzahl pro Filter und «Alle» als aktiv', async () => {
    await openList();
    expect(within(main().getByRole('group', { name: 'Filter' })).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Alle 4',
      'Vorhanden 2',
      'Gesucht 2',
    ]);
    expect(filterButton(/^Alle/)).toHaveAttribute('aria-pressed', 'true');
  });

  it('zeigt mit «Vorhanden» nur Bücher mit Exemplar', async () => {
    const { user } = await openList();
    await user.click(filterButton(/^Vorhanden/));
    expect(filterButton(/^Vorhanden/)).toHaveAttribute('aria-pressed', 'true');
    expect(filterButton(/^Alle/)).toHaveAttribute('aria-pressed', 'false');
    expect(listTitles()).toEqual(['Momo', 'Tintenherz']);
  });

  it('zeigt mit «Gesucht» nur fehlende Bücher', async () => {
    const { user } = await openList();
    await user.click(filterButton(/^Gesucht/));
    expect(listTitles()).toEqual(['Der Hobbit', 'Ohne Angaben']);
  });

  it('kombiniert Filter, Suche und Sortierung, die Zahlen folgen der Suche', async () => {
    const { user } = await openList();
    await user.type(main().getByRole('searchbox'), 'o');
    await user.click(filterButton(/^Vorhanden/));
    await user.selectOptions(main().getByRole('combobox', { name: 'Sortieren' }), 'Zuletzt erfasst');
    expect(listTitles()).toEqual(['Momo', 'Tintenherz']);
    await user.clear(main().getByRole('searchbox'));
    await user.type(main().getByRole('searchbox'), 'ende');
    expect(filterButton(/^Alle/)).toHaveTextContent('Alle 1');
    expect(filterButton(/^Gesucht/)).toHaveTextContent('Gesucht 0');
    expect(listTitles()).toEqual(['Momo']);
  });

  it('meldet, wenn kein gesuchtes Buch zur Suche passt', async () => {
    const { user } = await openList('/buecher?q=momo');
    await user.click(filterButton(/^Gesucht/));
    expect(main().getByText('Kein gesuchtes Buch passt zu «momo».')).toBeInTheDocument();
    expect(main().queryAllByRole('listitem')).toHaveLength(0);
  });

  it('meldet, wenn kein vorhandenes Buch zur Suche passt', async () => {
    const { user } = await openList('/buecher?q=hobbit');
    await user.click(filterButton(/^Vorhanden/));
    expect(main().getByText('Kein vorhandenes Buch passt zu «hobbit».')).toBeInTheDocument();
  });

  it('meldet, wenn es keine gesuchten Bücher gibt', async () => {
    await resetDb();
    await addBook({ title: 'Momo' }, '2026-01-01T00:00:00.000Z');
    const { user } = await openList();
    await user.click(filterButton(/^Gesucht/));
    expect(main().getByText('Keine gesuchten Bücher – du hast alle erfassten Bücher.')).toBeInTheDocument();
  });

  it('meldet, wenn noch kein Buch vorhanden ist', async () => {
    await resetDb();
    await addBook({ title: 'Momo', owned: false }, '2026-01-01T00:00:00.000Z');
    const { user } = await openList();
    await user.click(filterButton(/^Vorhanden/));
    expect(main().getByText('Noch kein Buch ist als vorhanden markiert.')).toBeInTheDocument();
  });
});

describe('Wahl merken', () => {
  it('behält Sortierung und Filter beim nächsten Öffnen', async () => {
    const first = await openList();
    await first.user.click(filterButton(/^Gesucht/));
    await first.user.selectOptions(main().getByRole('combobox', { name: 'Sortieren' }), 'Zuletzt erfasst');
    first.unmount();

    await openList();
    expect(main().getByRole('combobox', { name: 'Sortieren' })).toHaveValue('recent');
    expect(filterButton(/^Gesucht/)).toHaveAttribute('aria-pressed', 'true');
    expect(listTitles()).toEqual(['Ohne Angaben', 'Der Hobbit']);
  });

  it('ignoriert eine ungültige gespeicherte Wahl', async () => {
    localStorage.setItem(BOOK_LIST_PREFS_KEY, JSON.stringify({ sort: 'quatsch', filter: 'owned' }));
    renderApp('/buecher');
    expect(await main().findByText('Momo')).toBeInTheDocument();
    expect(main().getByRole('combobox', { name: 'Sortieren' })).toHaveValue('title');
    expect(listTitles()).toEqual(['Momo', 'Tintenherz']);
  });
});
