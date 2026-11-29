import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { listBooks, type BookSummary } from '../db/books';
import { listSeries, type SeriesOverview } from '../db/series';
import { filterBooks, queryTokens } from '../domain/search';
import { normalizeIsbn } from '../domain/isbn';
import { filterSeries, matchOwnSeries, seriesContextByBook, type BookSeriesContext, type SeriesMatch } from '../domain/fleaMarket';
import { useIsbnLookup } from '../lib/useIsbnLookup';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { SeriesStrip } from '../components/SeriesStrip';
import { OwnedBadge, SearchField, buttonClass } from '../components/ui';
import { InstallHint } from '../components/InstallApp';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { ScanIcon } from '../components/Icons';

const missingText = (numbers: number[]) => numbers.map((n) => String(n).replace('.', ',')).join(', ');

export function FleaMarketPage() {
  const books = useLiveQuery(listBooks, []);
  const series = useLiveQuery(listSeries, []);
  const [params, setParams] = useSearchParams();
  const [scannerOpen, setScannerOpen] = useState(false);
  const query = params.get('q') ?? '';
  const hasQuery = queryTokens(query).length > 0;
  const ready = books !== undefined && series !== undefined;

  const results = ready && hasQuery ? filterBooks(books, query) : [];
  const seriesHits = ready && hasQuery ? filterSeries(series, query) : [];
  const contexts = series ? seriesContextByBook(series) : new Map<string, BookSeriesContext[]>();

  // Unbekannte ISBN: im Internet nachschlagen und mit den eigenen Serien vergleichen
  const isbn = normalizeIsbn(query);
  const lookup = useIsbnLookup(ready && isbn && results.length === 0 ? isbn : null);

  const setQuery = (q: string) => setParams(q ? { q } : {}, { replace: true });

  return (
    <>
      <PageHeader title="Flohmarkt">Schnell prüfen: Habe ich das schon?</PageHeader>

      <InstallHint />

      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <SearchField value={query} onChange={setQuery} label="Titel, Autor oder ISBN suchen" placeholder="Titel, Autor oder ISBN" large autoFocus />
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          aria-label="Barcode scannen"
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-stone-950 hover:bg-accent-strong"
        >
          <ScanIcon />
        </button>
      </div>

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(scanned) => {
          setScannerOpen(false);
          setQuery(scanned);
        }}
      />

      <div className="mt-4 space-y-4" aria-live="polite">
        {!hasQuery && (
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Tippe einen Titel, Autor, eine Serie oder ISBN ein oder scanne den Barcode auf der Buchrückseite.
          </p>
        )}

        {hasQuery && ready && results.length === 0 && seriesHits.length === 0 && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
            <p className="text-lg font-semibold text-red-800 dark:text-red-300">✗ Nicht in deiner Sammlung</p>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">Kein Buch passt zu «{query}».</p>
            {isbn && <LookupInfo lookup={lookup} series={series} />}
            <Link to={`/buecher/neu?q=${encodeURIComponent(query.trim())}`} className={`${buttonClass.secondary} mt-3 w-full`}>
              Als neues Buch erfassen
            </Link>
          </div>
        )}

        {results.length > 0 && (
          <section aria-label="Bücher">
            <p className="mb-1 text-sm text-stone-500 dark:text-stone-400">{results.length} Treffer</p>
            <ul className="divide-y divide-stone-200 dark:divide-stone-800">
              {results.map((book) => (
                <BookResult key={book.id} book={book} contexts={contexts.get(book.id) ?? []} />
              ))}
            </ul>
          </section>
        )}

        {seriesHits.length > 0 && (
          <section aria-label="Serien">
            <h2 className="mb-2 text-sm font-semibold text-stone-500 dark:text-stone-400">Serien</h2>
            <ul className="space-y-3">
              {seriesHits.map((s) => (
                <SeriesResult key={s.id} series={s} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

/** Ein Buch-Treffer mit Besitz-Status und den Serien, in denen es vorkommt */
function BookResult({ book, contexts }: { book: BookSummary; contexts: BookSeriesContext[] }) {
  const wanted = !book.owned && contexts.length > 0;
  return (
    <li className="py-3">
      <Link to={`/buecher/${book.id}`} className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block truncate font-medium">{book.title}</span>
          <span className="block truncate text-sm text-stone-500 dark:text-stone-400">
            {[book.authors.join(', '), book.year].filter(Boolean).join(' · ')}
          </span>
        </span>
        <OwnedBadge owned={book.owned} large />
      </Link>
      {wanted && <p className="mt-2 text-sm font-semibold text-accent-strong dark:text-accent">★ Gesucht – dieser Band fehlt dir noch</p>}
      {contexts.map(({ series, slotLabel }) => (
        <div key={series.id} className="mt-2">
          <Link to={`/serien/${series.id}`} className="text-sm font-medium hover:underline">
            {series.name} · {slotLabel}
          </Link>
          <div className="mt-1">
            <SeriesStrip slots={series.progress.slots} highlight={slotLabel} />
          </div>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            {series.progress.missingNumbers.length > 0
              ? `${series.progress.owned}/${series.progress.total} vorhanden · Es fehlen: ${missingText(series.progress.missingNumbers)}`
              : `${series.progress.owned}/${series.progress.total} vorhanden · Serie vollständig ✓`}
          </p>
        </div>
      ))}
    </li>
  );
}

/** Eine Serie als Treffer der Suche */
function SeriesResult({ series }: { series: SeriesOverview }) {
  const { progress } = series;
  return (
    <li className="rounded-2xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
      <Link to={`/serien/${series.id}`} className="font-medium hover:underline">
        {series.name}
      </Link>
      <div className="mt-2">
        <ProgressBar owned={progress.owned} total={progress.total} label={`Fortschritt ${series.name}`} />
      </div>
      <div className="mt-2">
        <SeriesStrip slots={progress.slots} />
      </div>
      <p className="mt-1 text-sm">
        {progress.missingNumbers.length > 0 ? `Es fehlen: ${missingText(progress.missingNumbers)}` : progress.total > 0 ? 'Serie vollständig ✓' : 'Noch keine Bände erfasst'}
      </p>
    </li>
  );
}

/** Infos zu einer unbekannten ISBN aus dem Internet und Abgleich mit den eigenen Serien */
/** Wird nur angezeigt, wenn Bücher und Serien geladen sind (ready) */
function LookupInfo({ lookup, series }: { lookup: ReturnType<typeof useIsbnLookup>; series: SeriesOverview[] }) {
  if (lookup.state === 'idle') return null;
  if (lookup.state === 'loading') {
    return <p className="mt-3 text-sm text-stone-600 dark:text-stone-400">Suche Buchdaten zu dieser ISBN …</p>;
  }
  const { result } = lookup;
  if (result.status === 'offline') return <p className="mt-3 text-sm">Offline – die Buchdaten können gerade nicht nachgeschlagen werden.</p>;
  if (result.status === 'not-found') return <p className="mt-3 text-sm">Zu dieser ISBN wurden keine Buchdaten gefunden.</p>;
  if (result.status === 'error') return <p className="mt-3 text-sm">{result.message}</p>;

  const { data } = result;
  const matches = matchOwnSeries(series, data.series);
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-white p-3 text-sm dark:bg-stone-900">
      <p>
        <strong>{data.title || 'Unbekannter Titel'}</strong>
        {data.authors.length > 0 && <> – {data.authors.join(', ')}</>}
      </p>
      {matches.map((match) => (
        <SeriesMatchLine key={match.seriesName} match={match} />
      ))}
    </div>
  );
}

function SeriesMatchLine({ match }: { match: SeriesMatch }) {
  const volume = match.volumeText ? `${match.volumeText} ` : '';
  switch (match.kind) {
    case 'missing':
      return (
        <p className="rounded-lg bg-amber-100 p-2 font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          ★ {volume}deiner Serie «{match.seriesName}» – fehlt dir noch!
        </p>
      );
    case 'owned':
      return (
        <p className="rounded-lg bg-green-100 p-2 text-green-900 dark:bg-green-950 dark:text-green-200">
          ✓ {volume}von «{match.seriesName}» hast du schon (in einer anderen Ausgabe).
        </p>
      );
    case 'unknown-volume':
      return <p>Gehört zu deiner Serie «{match.seriesName}»{match.volumeText ? ` (${match.volumeText})` : ''}.</p>;
    case 'foreign':
      return (
        <p className="text-stone-600 dark:text-stone-400">
          Teil der Serie «{match.seriesName}»{match.volumeText ? ` (${match.volumeText})` : ''}.
        </p>
      );
  }
}
