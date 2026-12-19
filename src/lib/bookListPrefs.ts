// Merkt sich Sortierung und Filter der Bücherliste (pro Version: stabil und Beta getrennt)

import { CHANNEL, storageKey } from './channel';
import { isBookSort, isOwnershipFilter, type BookSort, type OwnershipFilter } from '../domain/bookList';

export const BOOK_LIST_PREFS_KEY = storageKey('book-list', CHANNEL);

export interface BookListPrefs {
  sort: BookSort;
  filter: OwnershipFilter;
}

export const DEFAULT_PREFS: BookListPrefs = { sort: 'title', filter: 'all' };

/** Gespeicherte Wahl; Unbekanntes oder Kaputtes fällt auf die Voreinstellung zurück */
export function loadBookListPrefs(): BookListPrefs {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(BOOK_LIST_PREFS_KEY) ?? '{}');
    const value = (raw ?? {}) as Record<string, unknown>;
    return {
      sort: isBookSort(value.sort) ? value.sort : DEFAULT_PREFS.sort,
      filter: isOwnershipFilter(value.filter) ? value.filter : DEFAULT_PREFS.filter,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveBookListPrefs(prefs: BookListPrefs): void {
  try {
    localStorage.setItem(BOOK_LIST_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ohne Speicher gilt die Wahl nur, bis die Seite verlassen wird
  }
}
