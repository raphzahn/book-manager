// Suche nach Titel, Autor oder ISBN – tolerant gegenüber Umlauten, Gross-/Kleinschreibung
// und Satzzeichen. Reine Funktionen ohne Datenbankzugriff.

import { cleanIsbn, normalizeIsbn } from './isbn';

const UMLAUT_BASE: Record<string, string> = { ä: 'a', ö: 'o', ü: 'u', ß: 'ss' };
const UMLAUT_LONG: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

function normalize(text: string, umlauts: Record<string, string>): string {
  return text
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => umlauts[c]!)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // übrige Akzente entfernen (é → e)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Normalisiert einen Text für die Suche. Liefert zwei Varianten, damit sowohl «hüter»,
 * «huter» als auch «hueter» gefunden werden: ä→a und ä→ae.
 */
export function searchVariants(text: string): [string, string] {
  return [normalize(text, UMLAUT_BASE), normalize(text, UMLAUT_LONG)];
}

/** Zerlegt eine Suchanfrage in normalisierte Wörter (ä→a) */
export function queryTokens(query: string): string[] {
  const normalized = normalize(query, UMLAUT_BASE);
  return normalized ? normalized.split(' ') : [];
}

export interface SearchableBook {
  title: string;
  authors: string[];
  isbns: string[];
}

/**
 * Prüft, ob ein Buch zur Suchanfrage passt.
 * - Sieht die Anfrage wie eine gültige ISBN aus (10 oder 13 Stellen), zählt nur ein exakter ISBN-Treffer.
 * - Besteht sie nur aus Ziffern (mind. 4), wird zusätzlich in den ISBNs gesucht.
 * - Sonst muss jedes Wort im Titel oder in einem Autor vorkommen (Reihenfolge egal).
 */
export function matchesQuery(book: SearchableBook, query: string): boolean {
  const isbn = normalizeIsbn(query);
  if (isbn) return book.isbns.includes(isbn);

  const tokens = queryTokens(query);
  if (tokens.length === 0) return false;

  const digits = cleanIsbn(query);
  if (/^\d{4,}$/.test(digits) && /^[\d\s-]+$/.test(query.trim()) && book.isbns.some((i) => i.includes(digits))) {
    return true;
  }

  const haystacks = searchVariants([book.title, ...book.authors].join(' '));
  return tokens.every((token) => haystacks.some((h) => h.includes(token)));
}

/** Filtert eine Liste; eine leere Anfrage liefert alle Einträge unverändert */
export function filterBooks<T extends SearchableBook>(books: T[], query: string): T[] {
  if (queryTokens(query).length === 0) return books;
  return books.filter((b) => matchesQuery(b, query));
}
