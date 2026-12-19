// Bücherliste sortieren und nach Besitz filtern. Reine Funktionen ohne Datenbankzugriff.

export type BookSort = 'title' | 'author' | 'year' | 'recent';
export type OwnershipFilter = 'all' | 'owned' | 'wanted';

export const SORT_LABELS: Record<BookSort, string> = {
  title: 'Titel',
  author: 'Autor',
  year: 'Jahr (neueste zuerst)',
  recent: 'Zuletzt erfasst',
};

export const FILTER_LABELS: Record<OwnershipFilter, string> = {
  all: 'Alle',
  owned: 'Vorhanden',
  wanted: 'Gesucht',
};

export interface SortableBook {
  title: string;
  authors: string[];
  year: number | null;
  owned: boolean;
  createdAt: string;
}

const compareText = (a: string, b: string) => a.localeCompare(b, 'de', { sensitivity: 'base', numeric: true });

/** Nachname zum Sortieren: letztes Wort des ersten Autors («J. R. R. Tolkien» → «Tolkien») */
export function authorSortKey(authors: string[]): string {
  const first = authors.find((a) => a.trim() !== '')?.trim() ?? '';
  return first.split(/\s+/).at(-1)!; // split liefert immer mindestens ein Element
}

/** Leere Werte (kein Autor, kein Jahr) kommen immer ans Ende, gleiche Werte nach Titel */
function compare(sort: BookSort, a: SortableBook, b: SortableBook): number {
  switch (sort) {
    case 'author': {
      const [ka, kb] = [authorSortKey(a.authors), authorSortKey(b.authors)];
      if (!ka !== !kb) return ka ? -1 : 1;
      return compareText(ka, kb);
    }
    case 'year':
      if ((a.year === null) !== (b.year === null)) return a.year === null ? 1 : -1;
      return (b.year ?? 0) - (a.year ?? 0);
    case 'recent':
      return b.createdAt.localeCompare(a.createdAt);
    case 'title':
      return 0;
  }
}

/** Sortierte Kopie; die Eingabe bleibt unverändert */
export function sortBooks<T extends SortableBook>(books: T[], sort: BookSort): T[] {
  return [...books].sort((a, b) => compare(sort, a, b) || compareText(a.title, b.title));
}

export function filterByOwnership<T extends SortableBook>(books: T[], filter: OwnershipFilter): T[] {
  if (filter === 'all') return books;
  return books.filter((b) => b.owned === (filter === 'owned'));
}

export function isBookSort(value: unknown): value is BookSort {
  return typeof value === 'string' && Object.hasOwn(SORT_LABELS, value);
}

export function isOwnershipFilter(value: unknown): value is OwnershipFilter {
  return typeof value === 'string' && Object.hasOwn(FILTER_LABELS, value);
}
