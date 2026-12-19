import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { listBooks, type BookSummary } from '../db/books';
import { listSeries, type SeriesOverview } from '../db/series';
import { normalizeIsbn } from '../domain/isbn';
import { matchOwnSeries, seriesContextByBook, type BookSeriesContext, type SeriesMatch } from '../domain/fleaMarket';
import { useIsbnLookup } from '../lib/useIsbnLookup';
import { PageHeader } from '../components/PageHeader';
import { SeriesStrip } from '../components/SeriesStrip';
import { OwnedBadge, buttonClass } from '../components/ui';
import { InstallHint } from '../components/InstallApp';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { ScanIcon } from '../components/Icons';

const missingText = (numbers: number[]) => numbers.map((n) => String(n).replace('.', ',')).join(', ');

export function FleaMarketPage() {
  const books = useLiveQuery(listBooks, []);
  const series = useLiveQuery(listSeries, []);
  const [params, setParams] = useSearchParams();
  const [scannerOpen, setScannerOpen] = useState(false);
  const isbn = normalizeIsbn(params.get('q') ?? '');
  const ready = books !== undefined && series !== undefined;

  const results = ready && isbn ? books.filter((b) => b.isbns.includes(isbn)) : [];
  const contexts = series ? seriesContextByBook(series) : new Map<string, BookSeriesContext[]>();

  // Unbekannte ISBN: im Internet nachschlagen und mit den eigenen Serien vergleichen
  const lookup = useIsbnLookup(ready && isbn && results.length === 0 ? isbn : null);

  return (
    <>
      <PageHeader title="Flohmarkt">Schnell prüfen: Habe ich das schon?</PageHeader>

      <InstallHint />

      <button type="button" onClick={() => setScannerOpen(true)} className={`${buttonClass.primary} flex h-16 w-full items-center justify-center gap-3 text-lg`}>
        <ScanIcon />
        Barcode scannen
      </button>

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(scanned) => {
          setScannerOpen(false);
          setParams({ q: scanned }, { replace: true });
        }}
      />

      <div className="mt-4 space-y-4" aria-live="polite">
        {!isbn && (
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Scanne den Barcode auf der Buchrückseite. Nach Titel oder Autor suchst du unter «Bücher».
          </p>
        )}

        {isbn && ready && results.length === 0 && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
            <p className="text-lg font-semibold text-red-800 dark:text-red-300">✗ Nicht in deiner Sammlung</p>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">Kein Buch mit der ISBN {isbn}.</p>
            <LookupInfo lookup={lookup} series={series} />
            <Link to={`/buecher/neu?q=${isbn}`} className={`${buttonClass.secondary} mt-3 w-full`}>
              Als neues Buch erfassen
            </Link>
          </div>
        )}

        {results.length > 0 && (
          <section aria-label="Bücher">
            <p className="mb-1 text-sm text-stone-500 dark:text-stone-400">ISBN {isbn}</p>
            <ul className="divide-y divide-stone-200 dark:divide-stone-800">
              {results.map((book) => (
                <BookResult key={book.id} book={book} contexts={contexts.get(book.id) ?? []} />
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
