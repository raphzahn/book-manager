// Buchdaten von Google Books (dritte Quelle, vor allem für englische und Indie-Bücher).
// Braucht einen eigenen API-Schlüssel (VITE_GOOGLE_BOOKS_KEY). Er steht im App-Code und ist deshalb
// bei Google auf die Adresse der App und die Books API eingeschränkt. Ohne Schlüssel wird Google übersprungen.

import { normalizeIsbn } from '../domain/isbn';
import { MAX_HITS_PER_SOURCE, words, type SearchHit, type TitleQuery } from './search';
import type { BookData, LookupOptions, SeriesSuggestion } from './types';

export const GOOGLE_BOOKS_URL = 'https://www.googleapis.com/books/v1/volumes';

/** Schlüssel aus der Umgebung beim Build; leer = Google Books wird nicht gefragt */
export function googleBooksKey(): string {
  return (import.meta.env.VITE_GOOGLE_BOOKS_KEY ?? '').trim();
}

export function googleBooksUrl(q: string, key: string): string {
  const params = new URLSearchParams({ q, maxResults: String(MAX_HITS_PER_SOURCE), printType: 'books', key });
  return `${GOOGLE_BOOKS_URL}?${params}`;
}

/** Google-Abfrage für Titel und Autor: jedes Wort einzeln («intitle:curse intitle:breaker inauthor:kucsera») */
export function googleSearchQuery(query: TitleQuery): string {
  return [...words(query.title).map((w) => `intitle:${w}`), ...words(query.author).map((w) => `inauthor:${w}`)].join(' ');
}

interface GoogleVolumeInfo {
  title?: string;
  authors?: string[];
  publishedDate?: string;
  publisher?: string;
  industryIdentifiers?: { type?: string; identifier?: string }[];
}

const clean = (value: string | undefined) => (value ?? '').normalize('NFC').trim();

/** Google hängt die Serie oft an den Titel: «Fae and Fare (The Wandering Inn Series, Book 3)» */
const SERIES_IN_TITLE = /^(.+?)\s*\((.+?),\s*(?:Book|Band|Bd\.|Volume|Vol\.)\s*(\d+(?:[.,]\d+)?)\)$/i;

/** Trennt eine Serienangabe vom Titel ab */
export function splitGoogleTitle(title: string): { title: string; series: SeriesSuggestion[] } {
  const match = title.match(SERIES_IN_TITLE);
  if (!match) return { title, series: [] };
  return { title: match[1]!, series: [{ name: match[2]!.replace(/\s+(Series|Reihe|Serie)$/i, ''), volumeLabel: match[3]! }] };
}

export function googleVolumeToHit(info: GoogleVolumeInfo): SearchHit {
  const year = info.publishedDate?.match(/^\d{4}/)?.[0];
  const ids = info.industryIdentifiers ?? [];
  // ISBN-13 bevorzugen, sonst ISBN-10 umwandeln
  const isbn = [...ids.filter((i) => i.type === 'ISBN_13'), ...ids.filter((i) => i.type === 'ISBN_10')]
    .map((i) => normalizeIsbn(i.identifier ?? ''))
    .find((i) => i !== null);
  const { title, series } = splitGoogleTitle(clean(info.title));
  return {
    source: 'google',
    title,
    authors: (info.authors ?? []).map(clean).filter(Boolean),
    year: year ? Number(year) : null,
    publisher: clean(info.publisher),
    format: '',
    series,
    isbn13: isbn ?? null,
  };
}

async function fetchVolumes(q: string, options: LookupOptions): Promise<SearchHit[]> {
  const key = googleBooksKey();
  if (!key) return [];
  const response = await (options.fetch ?? fetch)(googleBooksUrl(q, key), { signal: options.signal });
  if (!response.ok) throw new Error(`Google Books antwortet mit HTTP ${response.status}`);
  const { items = [] } = (await response.json()) as { items?: { volumeInfo?: GoogleVolumeInfo }[] };
  return items.map((item) => googleVolumeToHit(item.volumeInfo ?? {})).filter((hit) => hit.title);
}

/** Fragt Google Books nach einer ISBN-13. Gibt null zurück, wenn nichts gefunden wurde oder kein Schlüssel da ist. */
export async function lookupGoogleBooks(isbn13: string, options: LookupOptions = {}): Promise<BookData | null> {
  const [hit] = await fetchVolumes(`isbn:${isbn13}`, options);
  if (!hit) return null;
  const { isbn13: _, ...data } = hit;
  return data;
}

export async function searchGoogleBooks(query: TitleQuery, options: LookupOptions = {}): Promise<SearchHit[]> {
  return fetchVolumes(googleSearchQuery(query), options);
}
