// Buchdaten von Open Library (Ergänzung, wenn die DNB nichts oder zu wenig liefert)

import { FORMATS } from '../domain/bookForm';
import { filterSeriesSuggestions, splitSeriesText } from './seriesSuggestions';
import type { BookData, LookupOptions } from './types';

export function openLibraryUrl(isbn13: string): string {
  return `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn13}&format=json&jscmd=details`;
}

interface OpenLibraryDetails {
  title?: string;
  authors?: { name?: string }[];
  publish_date?: string;
  publishers?: string[];
  series?: string[];
  physical_format?: string;
}

/** «Taschenbuch», «Paperback», «Hardcover», «gebunden» → Format aus FORMATS oder leer */
export function openLibraryFormat(physicalFormat: string | undefined): string {
  const text = (physicalFormat ?? '').trim().toLowerCase();
  if (!text) return '';
  if (/hardcover|hardback|gebunden/.test(text)) return 'Hardcover';
  if (/^e-?book$|electronic|kindle|epub/.test(text)) return 'E-Book';
  if (/audio|hörbuch|cd/.test(text)) return 'Hörbuch';
  return FORMATS.find((f) => f.toLowerCase() === text) ?? '';
}

/** Text bereinigen und in die übliche Unicode-Form bringen (wie bei der DNB) */
const text = (value: string | undefined) => (value ?? '').normalize('NFC').trim();

export function openLibraryToBook(details: OpenLibraryDetails): BookData {
  const publisher = text(details.publishers?.[0]);
  const year = details.publish_date?.match(/\d{4}/)?.[0];
  return {
    source: 'openlibrary',
    title: text(details.title),
    authors: (details.authors ?? []).map((a) => text(a.name)).filter(Boolean),
    year: year ? Number(year) : null,
    publisher,
    format: openLibraryFormat(details.physical_format),
    series: filterSeriesSuggestions((details.series ?? []).map((s) => splitSeriesText(text(s))), publisher),
  };
}

/** Fragt Open Library nach einer ISBN-13. Gibt null zurück, wenn nichts gefunden wurde. */
export async function lookupOpenLibrary(isbn13: string, options: LookupOptions = {}): Promise<BookData | null> {
  const fetchFn = options.fetch ?? fetch;
  const response = await fetchFn(openLibraryUrl(isbn13), { signal: options.signal });
  if (!response.ok) throw new Error(`Open Library antwortet mit HTTP ${response.status}`);
  const json = (await response.json()) as Record<string, { details?: OpenLibraryDetails }>;
  const details = json[`ISBN:${isbn13}`]?.details;
  return details ? openLibraryToBook(details) : null;
}
