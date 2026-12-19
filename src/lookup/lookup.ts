// ISBN nachschlagen: DNB, Open Library und (mit Schlüssel) Google Books gleichzeitig abfragen und zusammenführen.
// Die DNB hat Vorrang (beste Abdeckung deutscher Ausgaben); Open Library und Google Books füllen Lücken.

import { lookupDnb } from './dnb';
import { lookupOpenLibrary } from './openLibrary';
import { googleBooksKey, lookupGoogleBooks } from './googleBooks';
import type { BookData, LookupSource } from './types';

export type LookupResult = { status: 'found'; data: BookData; sources: LookupSource[] } | FailureResult;

export interface IsbnLookupOptions {
  fetch?: typeof fetch;
  /** Abbruch nach dieser Zeit (Standard 10 Sekunden) */
  timeoutMs?: number;
  /** Ob das Gerät online ist (Standard: navigator.onLine) */
  online?: boolean;
}

/**
 * Führt die Daten mehrerer Quellen zusammen; die vorderen haben Vorrang, die hinteren füllen nur Lücken.
 * «sources» nennt die Quellen, deren Angaben tatsächlich verwendet wurden.
 */
export function mergeBookData(...items: (BookData | null)[]): { data: BookData; sources: LookupSource[] } | null {
  const present = items.filter((item): item is BookData => item !== null);
  if (present.length === 0) return null;
  const used = new Set<LookupSource>([present[0]!.source]);
  const pick = <T,>(has: (d: BookData) => boolean, get: (d: BookData) => T, empty: T): T => {
    const from = present.find(has);
    if (!from) return empty;
    used.add(from.source);
    return get(from);
  };
  const data: BookData = {
    source: present[0]!.source,
    title: pick((d) => !!d.title, (d) => d.title, ''),
    authors: pick((d) => d.authors.length > 0, (d) => d.authors, []),
    year: pick((d) => d.year !== null, (d) => d.year, null),
    publisher: pick((d) => !!d.publisher, (d) => d.publisher, ''),
    format: pick((d) => !!d.format, (d) => d.format, ''),
    series: pick((d) => d.series.length > 0, (d) => d.series, []),
  };
  return { data, sources: present.map((d) => d.source).filter((s) => used.has(s)) };
}

const isNetworkError = (reason: unknown) => reason instanceof TypeError;
const isTimeout = (reason: unknown) => reason instanceof DOMException && reason.name === 'AbortError';

export type FailureResult = { status: 'not-found' } | { status: 'offline' } | { status: 'error'; message: string };

/** Reihenfolge der Abfragen in lookupIsbn und searchBooks */
const SOURCE_ORDER = ['DNB', 'Open Library', 'Google Books'];

/** Namen der Quellen, die nicht geantwortet haben */
export function failedSources(results: PromiseSettledResult<unknown>[]): string[] {
  return SOURCE_ORDER.filter((_, index) => results[index]?.status === 'rejected');
}

/** «Google Books antwortet gerade nicht» */
export const noAnswerText = (failed: string[]) => `${failed.join(' und ')} ${failed.length === 1 ? 'antwortet' : 'antworten'} gerade nicht`;

/** Ergebnis, wenn keine Quelle etwas geliefert hat: nichts gefunden, offline oder Fehler */
export function failureResult(results: PromiseSettledResult<unknown>[]): FailureResult {
  const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map((r) => r.reason);
  if (failures.length === 0) return { status: 'not-found' };
  // Ohne Schlüssel wird Google übersprungen und kann deshalb nicht ausfallen
  const asked = googleBooksKey() ? results.length : results.length - 1;
  if (failures.length < asked) return { status: 'error', message: `Nichts gefunden. ${noAnswerText(failedSources(results))}.` };
  if (failures.every(isNetworkError)) return { status: 'offline' };
  if (failures.some(isTimeout)) return { status: 'error', message: 'Zeitüberschreitung – die Buchdatenbanken antworten nicht.' };
  return { status: 'error', message: 'Die Buchdatenbanken sind gerade nicht erreichbar.' };
}

/** Schlägt eine (normalisierte) ISBN-13 nach */
export async function lookupIsbn(isbn13: string, options: IsbnLookupOptions = {}): Promise<LookupResult> {
  const online = options.online ?? navigator.onLine;
  if (!online) return { status: 'offline' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10_000);
  const sourceOptions = { fetch: options.fetch, signal: controller.signal };

  try {
    const results = await Promise.allSettled([
      lookupDnb(isbn13, sourceOptions),
      lookupOpenLibrary(isbn13, sourceOptions),
      lookupGoogleBooks(isbn13, sourceOptions),
    ]);
    const merged = mergeBookData(...results.map((r) => (r.status === 'fulfilled' ? r.value : null)));
    if (merged) return { status: 'found', ...merged };
    return failureResult(results);
  } finally {
    clearTimeout(timer);
  }
}
