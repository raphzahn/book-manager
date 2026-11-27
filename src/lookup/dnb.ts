// Buchdaten von der Deutschen Nationalbibliothek (SRU-Schnittstelle, MARC21-xml, Daten CC0)

import { fieldsOf, parseMarcRecords, sub, type MarcRecord } from './marc';
import { filterSeriesSuggestions, splitSeriesText } from './seriesSuggestions';
import type { BookData, LookupOptions, SeriesSuggestion } from './types';

export const DNB_SRU_URL = 'https://services.dnb.de/sru/dnb';

export function dnbUrl(isbn13: string): string {
  const params = new URLSearchParams({
    version: '1.1',
    operation: 'searchRetrieve',
    maximumRecords: '1',
    recordSchema: 'MARC21-xml',
    query: `num=${isbn13}`,
  });
  return `${DNB_SRU_URL}?${params}`;
}

/** «Sanderson, Brandon» → «Brandon Sanderson» */
export function invertName(name: string): string {
  const [last, first] = name.split(/,\s*/, 2);
  return first ? `${first} ${last}` : name.trim();
}

/**
 * Format eines Datensatzes:
 * - Hörbuch: Datensatzkopf Position 6 = «i» (Tonaufnahme, als CD oder Download)
 * - E-Book: Text («a») als Online-Ressource (Steuerfeld 007 beginnt mit «cr»)
 * - sonst aus Einband-Angabe (020 $c) und Ausgabe (250 $a)
 */
export function dnbFormat(record: MarcRecord): string {
  const kind = record.leader[6];
  if (kind === 'i') return 'Hörbuch';
  if (kind === 'a' && (record.controlFields['007'] ?? []).some((c) => c.startsWith('cr'))) return 'E-Book';
  return bindingFormat(sub(fieldsOf(record, '020')[0], 'c'), sub(fieldsOf(record, '250')[0], 'a'));
}

/** Format aus Einband-Angabe (020 $c) und Ausgabe (250 $a) bei gedruckten Büchern */
export function bindingFormat(binding: string, edition: string): string {
  if (/taschenbuch/i.test(edition)) return 'Taschenbuch';
  if (/^\s*(pp|geb|gb|hardcover|gebunden)\b/i.test(binding)) return 'Hardcover';
  if (/^\s*(broschur|br\b|kart|kt\b)/i.test(binding)) return 'Broschur';
  return '';
}

function seriesOf(record: MarcRecord): SeriesSuggestion[] {
  // 800/830 mit $7: «am» = Buchreihe (vorschlagen), «as» = fortlaufende Verlagsreihe (weglassen)
  const added = [...fieldsOf(record, '800').map((f) => ({ f, name: sub(f, 't') })), ...fieldsOf(record, '830').map((f) => ({ f, name: sub(f, 'a') }))];
  const suggestions: SeriesSuggestion[] = added
    .filter(({ f }) => sub(f, '7') !== 'as')
    .map(({ f, name }) => ({ name, volumeLabel: sub(f, 'v') }));

  // Ohne 800/830: 490 mit Indikator 1 («als Reihe erfasst»); Indikator 0 (z. B. Hobbit-Presse) zählt nicht
  if (added.length === 0) {
    for (const f of fieldsOf(record, '490').filter((f) => f.ind1 === '1')) {
      const volume = sub(f, 'v');
      suggestions.push(volume ? { name: sub(f, 'a'), volumeLabel: volume } : splitSeriesText(sub(f, 'a')));
    }
  }

  // Mehrteiliges Werk im Titel: 245 $a = Reihe, $n = Band (z. B. «Die Tribute von Panem», «[Bd. 1].»)
  const title = fieldsOf(record, '245')[0];
  const part = sub(title, 'n');
  if (part) suggestions.push({ name: sub(title, 'a'), volumeLabel: part.replace(/^\[?\s*(bd\.?|band)\s*/i, '').replace(/[\]\s.]+$/, '') });

  return suggestions;
}

/** Wandelt einen MARC-Datensatz in Buchdaten um */
export function dnbRecordToBook(record: MarcRecord): BookData {
  const title = fieldsOf(record, '245')[0];
  const hasPart = Boolean(sub(title, 'n'));
  const publication = [...fieldsOf(record, '264'), ...fieldsOf(record, '260')].find((f) => sub(f, 'b'));
  const publisher = sub(publication, 'b');

  const authors = [...fieldsOf(record, '100'), ...fieldsOf(record, '700')]
    .filter((f) => !sub(f, 't') && f.subfields.some(([c, v]) => c === '4' && v === 'aut'))
    .map((f) => invertName(sub(f, 'a')))
    .filter(Boolean);

  const year008 = record.controlFields['008']?.[0]?.slice(7, 11) ?? '';
  const yearText = /^\d{4}$/.test(year008) ? year008 : (sub(publication, 'c').match(/\d{4}/)?.[0] ?? '');

  return {
    source: 'dnb',
    title: (hasPart ? sub(title, 'p') || sub(title, 'a') : sub(title, 'a')).replace(/[\s.:/;]+$/, ''),
    authors: [...new Set(authors)],
    year: yearText ? Number(yearText) : null,
    publisher,
    format: dnbFormat(record),
    series: filterSeriesSuggestions(seriesOf(record), publisher),
  };
}

/** Fragt die DNB nach einer ISBN-13. Gibt null zurück, wenn nichts gefunden wurde. */
export async function lookupDnb(isbn13: string, options: LookupOptions = {}): Promise<BookData | null> {
  const fetchFn = options.fetch ?? fetch;
  const response = await fetchFn(dnbUrl(isbn13), { signal: options.signal });
  if (!response.ok) throw new Error(`DNB antwortet mit HTTP ${response.status}`);
  const [record] = parseMarcRecords(await response.text());
  return record ? dnbRecordToBook(record) : null;
}
