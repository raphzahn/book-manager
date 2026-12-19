// ISBN nachschlagen: DNB und Open Library gleichzeitig abfragen und zusammenführen.
// Die DNB hat Vorrang (beste Abdeckung deutscher Ausgaben); Open Library füllt Lücken.

import { lookupDnb } from './dnb';
import { lookupOpenLibrary } from './openLibrary';
import type { BookData, LookupSource } from './types';

export type LookupResult = { status: 'found'; data: BookData; sources: LookupSource[] } | FailureResult;

export interface IsbnLookupOptions {
  fetch?: typeof fetch;
  /** Abbruch nach dieser Zeit (Standard 10 Sekunden) */
  timeoutMs?: number;
  /** Ob das Gerät online ist (Standard: navigator.onLine) */
  online?: boolean;
}

/** Führt die Daten zweier Quellen zusammen; die erste hat Vorrang */
export function mergeBookData(primary: BookData | null, secondary: BookData | null): { data: BookData; sources: LookupSource[] } | null {
  if (!primary && !secondary) return null;
  if (!primary || !secondary) {
    const only = (primary ?? secondary)!;
    return { data: only, sources: [only.source] };
  }
  const data: BookData = {
    source: primary.source,
    title: primary.title || secondary.title,
    authors: primary.authors.length > 0 ? primary.authors : secondary.authors,
    year: primary.year ?? secondary.year,
    publisher: primary.publisher || secondary.publisher,
    format: primary.format || secondary.format,
    series: primary.series.length > 0 ? primary.series : secondary.series,
  };
  const usedSecondary =
    (!primary.title && !!secondary.title) ||
    (primary.authors.length === 0 && secondary.authors.length > 0) ||
    (primary.year === null && secondary.year !== null) ||
    (!primary.publisher && !!secondary.publisher) ||
    (!primary.format && !!secondary.format) ||
    (primary.series.length === 0 && secondary.series.length > 0);
  return { data, sources: usedSecondary ? [primary.source, secondary.source] : [primary.source] };
}

const isNetworkError = (reason: unknown) => reason instanceof TypeError;
const isTimeout = (reason: unknown) => reason instanceof DOMException && reason.name === 'AbortError';

export type FailureResult = { status: 'not-found' } | { status: 'offline' } | { status: 'error'; message: string };

/** Ergebnis, wenn keine Quelle etwas geliefert hat: nichts gefunden, offline oder Fehler */
export function failureResult(results: PromiseSettledResult<unknown>[]): FailureResult {
  const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map((r) => r.reason);
  if (failures.length === 0) return { status: 'not-found' };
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
    const [dnb, ol] = await Promise.allSettled([lookupDnb(isbn13, sourceOptions), lookupOpenLibrary(isbn13, sourceOptions)]);
    const merged = mergeBookData(
      dnb.status === 'fulfilled' ? dnb.value : null,
      ol.status === 'fulfilled' ? ol.value : null,
    );
    if (merged) return { status: 'found', ...merged };

    return failureResult([dnb, ol]);
  } finally {
    clearTimeout(timer);
  }
}
