// Bücher nach Titel und/oder Autor suchen (wenn die ISBN fehlt oder nirgends erfasst ist).
// DNB und Open Library werden gleichzeitig gefragt; die DNB-Treffer stehen zuerst.

import { normalizeIsbn } from '../domain/isbn';
import { dnbRecordToBook, DNB_SRU_URL } from './dnb';
import { failureResult, type FailureResult, type IsbnLookupOptions } from './lookup';
import { fieldsOf, parseMarcRecords, sub } from './marc';
import type { BookData, LookupOptions } from './types';

export interface TitleQuery {
  title: string;
  author: string;
}

/** Ein Suchtreffer: Buchdaten plus ISBN der Ausgabe, falls bekannt */
export interface SearchHit extends BookData {
  isbn13: string | null;
}

export type SearchResult = { status: 'found'; hits: SearchHit[] } | FailureResult;

/** Höchstzahl Treffer pro Quelle */
export const MAX_HITS_PER_SOURCE = 10;

/** Einzelne Wörter ohne Satzzeichen (die DNB sucht wortweise, Anführungszeichen würden die Abfrage stören) */
export function words(text: string): string[] {
  return text.match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function hasSearchTerms(query: TitleQuery): boolean {
  return words(query.title).length + words(query.author).length > 0;
}

export function dnbSearchUrl(query: TitleQuery): string {
  const terms = [...words(query.title).map((w) => `tit=${w}`), ...words(query.author).map((w) => `per=${w}`)];
  const params = new URLSearchParams({
    version: '1.1',
    operation: 'searchRetrieve',
    maximumRecords: String(MAX_HITS_PER_SOURCE),
    recordSchema: 'MARC21-xml',
    query: terms.join(' and '),
  });
  return `${DNB_SRU_URL}?${params}`;
}

export function openLibrarySearchUrl(query: TitleQuery): string {
  const params = new URLSearchParams({ limit: String(MAX_HITS_PER_SOURCE), fields: 'title,author_name,first_publish_year,isbn,publisher' });
  if (words(query.title).length > 0) params.set('title', query.title.trim());
  if (words(query.author).length > 0) params.set('author', query.author.trim());
  return `https://openlibrary.org/search.json?${params}`;
}

/** Erste gültige ISBN einer Liste als ISBN-13 */
const firstIsbn = (candidates: string[]) => candidates.map(normalizeIsbn).find((i) => i !== null) ?? null;

export async function searchDnb(query: TitleQuery, options: LookupOptions = {}): Promise<SearchHit[]> {
  const response = await (options.fetch ?? fetch)(dnbSearchUrl(query), { signal: options.signal });
  if (!response.ok) throw new Error(`DNB antwortet mit HTTP ${response.status}`);
  return parseMarcRecords(await response.text()).map((record) => ({
    ...dnbRecordToBook(record),
    isbn13: firstIsbn(fieldsOf(record, '020').map((f) => sub(f, 'a'))),
  }));
}

interface OpenLibraryDoc {
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  isbn?: string[];
  publisher?: string[];
}

const clean = (value: string | undefined) => (value ?? '').normalize('NFC').trim();

export async function searchOpenLibrary(query: TitleQuery, options: LookupOptions = {}): Promise<SearchHit[]> {
  const response = await (options.fetch ?? fetch)(openLibrarySearchUrl(query), { signal: options.signal });
  if (!response.ok) throw new Error(`Open Library antwortet mit HTTP ${response.status}`);
  const { docs = [] } = (await response.json()) as { docs?: OpenLibraryDoc[] };
  return docs
    .filter((doc) => clean(doc.title))
    .map((doc) => ({
      source: 'openlibrary',
      title: clean(doc.title),
      authors: (doc.author_name ?? []).map(clean).filter(Boolean),
      year: doc.first_publish_year ?? null,
      publisher: clean(doc.publisher?.[0]),
      format: '',
      series: [],
      // Open Library fasst alle Ausgaben eines Werks zusammen; die erste ISBN steht für eine davon
      isbn13: firstIsbn(doc.isbn ?? []),
    }));
}

/** Sucht bei beiden Quellen; doppelte ISBNs erscheinen nur einmal (der DNB-Treffer bleibt) */
export async function searchBooks(query: TitleQuery, options: IsbnLookupOptions = {}): Promise<SearchResult> {
  const online = options.online ?? navigator.onLine;
  if (!online) return { status: 'offline' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10_000);
  const sourceOptions = { fetch: options.fetch, signal: controller.signal };

  try {
    const results = await Promise.allSettled([searchDnb(query, sourceOptions), searchOpenLibrary(query, sourceOptions)]);
    const seen = new Set<string>();
    const hits = results
      .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
      .filter((hit) => {
        if (!hit.isbn13) return true;
        if (seen.has(hit.isbn13)) return false;
        seen.add(hit.isbn13);
        return true;
      });
    return hits.length > 0 ? { status: 'found', hits } : failureResult(results);
  } finally {
    clearTimeout(timer);
  }
}
