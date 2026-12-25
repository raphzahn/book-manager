// Datenzugriff für Serien und die Zuordnung von Büchern zu Serien

import { createEntity, db, isActive } from './db';
import type { Series, SeriesEntry } from './types';
import { createBook, listBooks, type BookSummary } from './books';
import type { SeriesInput } from '../domain/seriesForm';
import { computeSeriesStatus, parseVolumeNumber, type SeriesStatus, type SeriesVolume } from '../domain/seriesStatus';

export interface SeriesOverview extends SeriesInput {
  id: string;
  status: Series['status'];
  progress: SeriesStatus;
}

/** Zuordnung eines Buchs zu einer Serie, aus Sicht des Buchs */
export interface BookSeriesLink {
  entryId: string;
  seriesId: string;
  seriesName: string;
  volumeNumber: number | null;
  volumeLabel: string;
}

const now = () => new Date().toISOString();
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });

function volumesOf(seriesId: string, entries: SeriesEntry[], books: Map<string, BookSummary>): SeriesVolume[] {
  return entries
    .filter((e) => e.seriesId === seriesId && books.has(e.workId))
    .map((e) => {
      const book = books.get(e.workId)!;
      return {
        entryId: e.id,
        volumeNumber: e.volumeNumber,
        volumeLabel: e.volumeLabel,
        book: { id: book.id, title: book.title, owned: book.owned },
      };
    });
}

function overview(series: Series, entries: SeriesEntry[], books: Map<string, BookSummary>): SeriesOverview {
  return {
    id: series.id,
    name: series.name,
    authors: series.authors,
    totalVolumes: series.totalVolumes,
    status: series.status,
    notes: series.notes,
    progress: computeSeriesStatus(series.totalVolumes, volumesOf(series.id, entries, books)),
  };
}

async function load() {
  const [series, entries, books] = await Promise.all([
    db.series.filter(isActive).toArray(),
    db.seriesEntries.filter(isActive).toArray(),
    listBooks(),
  ]);
  return { series, entries, books: new Map(books.map((b) => [b.id, b])) };
}

/** Alle Serien mit Fortschritt, alphabetisch */
export async function listSeries(): Promise<SeriesOverview[]> {
  const { series, entries, books } = await load();
  return series.map((s) => overview(s, entries, books)).sort(byName);
}

/** Eine Serie mit allen Bänden oder undefined, wenn sie nicht existiert oder gelöscht ist */
export async function getSeries(id: string): Promise<SeriesOverview | undefined> {
  const series = await db.series.get(id);
  if (!series || !isActive(series)) return undefined;
  const { entries, books } = await load();
  return overview(series, entries, books);
}

export async function createSeries(input: SeriesInput): Promise<string> {
  const series = createEntity<Series>({ ...input });
  await db.series.add(series);
  return series.id;
}

export async function updateSeries(id: string, input: SeriesInput): Promise<void> {
  const series = await db.series.get(id);
  if (!series || !isActive(series)) throw new Error(`Serie ${id} nicht gefunden`);
  await db.series.update(id, { ...input });
}

/** Löscht die Serie und ihre Zuordnungen (Soft-Delete). Die Bücher bleiben erhalten. */
export async function deleteSeries(id: string): Promise<void> {
  await db.transaction('rw', db.series, db.seriesEntries, async () => {
    const deletedAt = now();
    const entries = await db.seriesEntries.where('seriesId').equals(id).filter(isActive).toArray();
    await db.series.update(id, { deletedAt });
    await db.seriesEntries.bulkUpdate(entries.map((e) => ({ key: e.id, changes: { deletedAt } })));
  });
}

/**
 * Ordnet ein Buch einer Serie zu. Ist es bereits zugeordnet, wird nur die Bandnummer geändert.
 * volumeLabel ist der Rohtext («3», «Band 2,5»); die Zahl wird daraus gelesen.
 */
export async function addToSeries(seriesId: string, workId: string, volumeLabel: string): Promise<void> {
  const label = volumeLabel.trim();
  const volumeNumber = parseVolumeNumber(label);
  await db.transaction('rw', db.seriesEntries, async () => {
    const existing = await db.seriesEntries
      .where('workId')
      .equals(workId)
      .filter((e) => isActive(e) && e.seriesId === seriesId)
      .first();
    if (existing) {
      await db.seriesEntries.update(existing.id, { volumeNumber, volumeLabel: label });
    } else {
      await db.seriesEntries.add(createEntity<SeriesEntry>({ seriesId, workId, volumeNumber, volumeLabel: label }));
    }
  });
}

/**
 * Sucht eine Serie per Name (Gross-/Kleinschreibung und Umlaut-Schreibweise egal) oder legt sie an.
 * Für Serienvorschläge aus dem Nachschlagen. Gibt die ID zurück.
 */
export async function findOrCreateSeries(name: string, authors: string[] = []): Promise<string> {
  const key = (text: string) => text.normalize('NFC').trim().toLocaleLowerCase('de');
  const existing = await db.series.filter((s) => isActive(s) && key(s.name) === key(name)).first();
  if (existing) return existing.id;
  return createSeries({ name: name.normalize('NFC').trim(), authors, totalVolumes: null, status: 'unknown', notes: '' });
}

/**
 * Legt Bände aus einer Online-Quelle als gesuchte Bücher (ohne Exemplar) an und ordnet sie der Serie zu.
 * Alles oder nichts: Scheitert ein Band, wird keiner angelegt.
 */
export async function importVolumes(
  seriesId: string,
  authors: string[],
  volumes: { title: string; volumeLabel: string; year: number | null }[],
): Promise<void> {
  await db.transaction('rw', [db.works, db.editions, db.copies, db.seriesEntries], async () => {
    for (const v of volumes) {
      const id = await createBook({ title: v.title, authors, year: v.year, isbn: null, publisher: '', format: '', owned: false, notes: '' }, 'inventaire');
      await addToSeries(seriesId, id, v.volumeLabel);
    }
  });
}

/** Entfernt eine Zuordnung (Soft-Delete); Buch und Serie bleiben erhalten */
export async function removeFromSeries(entryId: string): Promise<void> {
  await db.seriesEntries.update(entryId, { deletedAt: now() });
}

/** Alle Serien eines Buchs mit Bandnummer, alphabetisch nach Serienname */
export async function getSeriesOfBook(workId: string): Promise<BookSeriesLink[]> {
  const entries = await db.seriesEntries.where('workId').equals(workId).filter(isActive).toArray();
  const links = await Promise.all(
    entries.map(async (e) => {
      const series = await db.series.get(e.seriesId);
      if (!series || !isActive(series)) return undefined;
      return { entryId: e.id, seriesId: series.id, seriesName: series.name, volumeNumber: e.volumeNumber, volumeLabel: e.volumeLabel };
    }),
  );
  return links.filter((l): l is BookSeriesLink => l !== undefined).sort((a, b) => a.seriesName.localeCompare(b.seriesName, 'de'));
}
