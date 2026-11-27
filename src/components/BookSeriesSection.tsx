import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { addToSeries, getSeriesOfBook, listSeries, removeFromSeries } from '../db/series';
import { formatVolume } from '../domain/seriesStatus';
import { buttonClass, inputClass } from './ui';

/** Serien eines Buchs anzeigen, zuordnen und entfernen (in der Buch-Detailansicht) */
export function BookSeriesSection({ bookId }: { bookId: string }) {
  const id = useId();
  const links = useLiveQuery(() => getSeriesOfBook(bookId), [bookId]);
  const allSeries = useLiveQuery(listSeries, []);
  const [seriesId, setSeriesId] = useState('');
  const [band, setBand] = useState('');

  if (!links || !allSeries) return null;

  const linked = new Set(links.map((l) => l.seriesId));
  const candidates = allSeries.filter((s) => !linked.has(s.id));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!seriesId) return;
    await addToSeries(seriesId, bookId, band);
    setSeriesId('');
    setBand('');
  };

  return (
    <section aria-labelledby={`${id}-title`} className="mb-6">
      <h2 id={`${id}-title`} className="mb-2 font-semibold">Serien</h2>

      {links.length > 0 ? (
        <ul className="mb-3 divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
          {links.map((link) => (
            <li key={link.entryId} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <Link to={`/serien/${link.seriesId}`} className="min-w-0 truncate hover:underline">
                {link.seriesName} · {link.volumeNumber === null && link.volumeLabel ? link.volumeLabel : formatVolume(link.volumeNumber)}
              </Link>
              <button
                type="button"
                onClick={() => removeFromSeries(link.entryId)}
                aria-label={`Aus Serie «${link.seriesName}» entfernen`}
                className="shrink-0 rounded-lg px-2 py-1 text-stone-500 hover:bg-stone-100 hover:text-missing dark:hover:bg-stone-800"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 text-sm text-stone-500 dark:text-stone-400">Gehört zu keiner Serie.</p>
      )}

      {candidates.length > 0 ? (
        <form onSubmit={submit} aria-label="Zu Serie hinzufügen" className="grid grid-cols-[1fr_5rem] gap-3">
          <div>
            <label htmlFor={`${id}-series`} className="mb-1 block text-sm font-medium">Serie</label>
            <select id={`${id}-series`} value={seriesId} onChange={(e) => setSeriesId(e.target.value)} className={inputClass}>
              <option value="">Bitte wählen …</option>
              {candidates.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-band`} className="mb-1 block text-sm font-medium">Band</label>
            <input id={`${id}-band`} value={band} onChange={(e) => setBand(e.target.value)} inputMode="decimal" className={inputClass} autoComplete="off" />
          </div>
          <button type="submit" disabled={!seriesId} className={`${buttonClass.secondary} col-span-2`}>
            Zu Serie hinzufügen
          </button>
        </form>
      ) : (
        allSeries.length === 0 && (
          <Link to="/serien/neu" className="text-sm font-medium text-accent-strong hover:underline dark:text-accent">
            Erste Serie anlegen
          </Link>
        )
      )}
    </section>
  );
}
