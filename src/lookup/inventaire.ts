// Seriendaten von Inventaire (freie Buchdatenbank auf Basis von Wikidata, Daten unter CC0).
// Liefert Serien zu einem Namen und ihre Bände mit Nummer, Titel und Erscheinungsdatum.
// Fehlende Bandnummern ergänzt Wikidata (Inventaire liest die Nummer nicht, wenn sie nur bei der Serienangabe steht).

import { parseVolumeNumber } from '../domain/seriesStatus';
import type { LookupOptions } from './types';

export const INVENTAIRE_API = 'https://inventaire.io/api';
export const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';

export interface OnlineSeries {
  uri: string;
  name: string;
  /** z. B. «Fantasy-Romanreihe von Brandon Sanderson» */
  description: string;
}

export interface OnlineVolume {
  uri: string;
  title: string;
  /** Bandangabe im Wortlaut der Quelle («5», «6.1»), leer = ohne Nummer */
  volumeLabel: string;
  volumeNumber: number | null;
  /** Erscheinungsdatum, so genau wie bekannt («2015-10-06», «2005»), leer = unbekannt */
  date: string;
}

async function getJson<T>(url: string, options: LookupOptions): Promise<T> {
  const response = await (options.fetch ?? fetch)(url, { signal: options.signal });
  if (!response.ok) throw new Error(`Inventaire antwortet mit HTTP ${response.status}`);
  return (await response.json()) as T;
}

export const seriesSearchUrl = (name: string) =>
  `${INVENTAIRE_API}/search?${new URLSearchParams({ types: 'series', search: name.trim(), lang: 'de', limit: '10' })}`;

export const seriesPartsUrl = (uri: string) => `${INVENTAIRE_API}/entities?${new URLSearchParams({ action: 'serie-parts', uri })}`;

export const labelsUrl = (uris: string[]) =>
  `${INVENTAIRE_API}/entities?${new URLSearchParams({ action: 'by-uris', uris: uris.join('|'), attributes: 'labels', lang: 'de' })}`;

/** SPARQL: Bandnummer (Qualifikator P1545 bei «Teil der Serie» P179) der angegebenen Werke */
export function ordinalsQuery(seriesUri: string, workUris: string[]): string {
  return `SELECT ?w ?o WHERE { VALUES ?w { ${workUris.join(' ')} } ?w p:P179 ?s . ?s ps:P179 ${seriesUri} ; pq:P1545 ?o }`;
}

export const ordinalsUrl = (seriesUri: string, workUris: string[]) =>
  `${WIKIDATA_SPARQL}?${new URLSearchParams({ format: 'json', query: ordinalsQuery(seriesUri, workUris) })}`;

/** Bandnummern aus Wikidata, Schlüssel «wd:Q…». Nur für Wikidata-Einträge; Fehler ergeben eine leere Liste. */
export async function wikidataOrdinals(seriesUri: string, workUris: string[], options: LookupOptions): Promise<Map<string, string>> {
  const works = workUris.filter((u) => u.startsWith('wd:'));
  if (!seriesUri.startsWith('wd:') || works.length === 0) return new Map();
  try {
    const { results } = await getJson<{ results: { bindings: { w: { value: string }; o: { value: string } }[] } }>(ordinalsUrl(seriesUri, works), options);
    const ordinals = new Map<string, string>();
    for (const b of results.bindings) {
      const uri = `wd:${b.w.value.split('/').pop()}`;
      if (!ordinals.has(uri)) ordinals.set(uri, b.o.value);
    }
    return ordinals;
  } catch {
    // Wikidata ist nur eine Ergänzung: ohne Antwort gelten die Nummern von Inventaire
    return new Map();
  }
}

/** Serien, deren Name zur Suche passt (beste zuerst) */
export async function searchSeries(name: string, options: LookupOptions = {}): Promise<OnlineSeries[]> {
  const { results = [] } = await getJson<{ results?: { uri: string; label?: string; description?: string }[] }>(seriesSearchUrl(name), options);
  return results.filter((r) => r.label).map((r) => ({ uri: r.uri, name: r.label!, description: r.description ?? '' }));
}

/** Bände einer Serie: nummerierte aufsteigend, danach die ohne Nummer. Unterserien werden ausgelassen. */
export async function seriesVolumes(uri: string, options: LookupOptions = {}): Promise<OnlineVolume[]> {
  const { parts = [] } = await getJson<{ parts?: { uri: string; type?: string; ordinal?: string; date?: string }[] }>(seriesPartsUrl(uri), options);
  const works = parts.filter((p) => p.type === 'work');
  if (works.length === 0) return [];
  // shortcut: alle Titel in einer Abfrage (mit 57 Bänden getestet); bei Fehlern mit sehr langen Serien aufteilen
  const [{ entities = {} }, ordinals] = await Promise.all([
    getJson<{ entities?: Record<string, { labels?: Record<string, string> }> }>(labelsUrl(works.map((w) => w.uri)), options),
    wikidataOrdinals(uri, works.filter((w) => !w.ordinal).map((w) => w.uri), options),
  ]);
  const volumes = works.map((w): OnlineVolume => {
    // Inventaire liefert ein Label: deutsch, wenn vorhanden, sonst in einer anderen Sprache
    const labels = entities[w.uri]?.labels ?? {};
    const label = (w.ordinal ?? ordinals.get(w.uri) ?? '').trim();
    return { uri: w.uri, title: labels.de ?? Object.values(labels)[0] ?? '', volumeLabel: label, volumeNumber: parseVolumeNumber(label), date: w.date ?? '' };
  });
  const order = (v: OnlineVolume) => v.volumeNumber ?? Infinity;
  return volumes.filter((v) => v.title).sort((a, b) => order(a) - order(b) || a.date.localeCompare(b.date));
}
