import { useId, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookForm } from '../components/BookForm';
import { PageHeader } from '../components/PageHeader';
import { BackLink, inputClass } from '../components/ui';
import { createBook } from '../db/books';
import { addToSeries, findOrCreateSeries, getSeries } from '../db/series';
import { EMPTY_FORM } from '../domain/bookForm';
import { normalizeIsbn } from '../domain/isbn';

/**
 * Neues Buch erfassen. Über die Adresse vorbelegbar:
 * - ?q=…            vom Flohmarkt (gescannte ISBN → ISBN-Feld, anderer Text → Titel)
 * - ?serie=ID&band=N direkt einer Serie zuordnen (Autoren der Serie werden übernommen)
 * Ist eine gültige ISBN vorbelegt, wird sie sofort nachgeschlagen.
 */
export function BookNewPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const bandId = useId();
  const query = params.get('q')?.trim() ?? '';
  const seriesId = params.get('serie');
  const [band, setBand] = useState(params.get('band') ?? '');

  // Ohne ?serie= sofort anzeigen; mit Serie erst, wenn sie geladen ist (null = lädt noch)
  const loaded = useLiveQuery(async () => (seriesId ? ((await getSeries(seriesId)) ?? undefined) : undefined), [seriesId], null);
  if (seriesId && loaded === null) return null;
  const series = loaded ?? undefined;

  const queryIsIsbn = normalizeIsbn(query) !== null;
  const initial = {
    ...EMPTY_FORM,
    ...(queryIsIsbn ? { isbn: query } : { title: query }),
    authors: series?.authors.join(', ') ?? '',
  };

  return (
    <>
      <BackLink to={series ? `/serien/${series.id}` : '/buecher'}>{series ? series.name : 'Bücher'}</BackLink>
      <PageHeader title="Buch erfassen" />

      {series && (
        <div className="mb-4 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
          <p className="mb-2 text-sm">
            Wird der Serie <strong>«{series.name}»</strong> zugeordnet.
          </p>
          <label htmlFor={bandId} className="mb-1 block text-sm font-medium">Band</label>
          <input id={bandId} value={band} onChange={(e) => setBand(e.target.value)} inputMode="decimal" className={inputClass} autoComplete="off" />
        </div>
      )}

      <BookForm
        initialValues={initial}
        submitLabel="Buch speichern"
        enableLookup
        autoLookup={queryIsIsbn}
        showSeriesSuggestions={!series}
        onSubmit={async (input, extras) => {
          const id = await createBook(input, extras.source);
          for (const suggestion of extras.series) {
            const suggestedId = await findOrCreateSeries(suggestion.name, input.authors);
            await addToSeries(suggestedId, id, suggestion.volumeLabel);
          }
          if (series) {
            await addToSeries(series.id, id, band);
            navigate(`/serien/${series.id}`, { replace: true });
          } else {
            navigate(`/buecher/${id}`, { replace: true });
          }
        }}
      />
    </>
  );
}
