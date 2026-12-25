import { useCallback, useId, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SeriesImportDialog } from '../components/SeriesImport';
import { EmptyState } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { BackLink, buttonClass, inputClass } from '../components/ui';
import { listBooks } from '../db/books';
import { addToSeries, deleteSeries, getSeries, type SeriesOverview } from '../db/series';
import { SERIES_STATUS_LABELS } from '../domain/seriesForm';
import type { SeriesSlot } from '../domain/seriesStatus';
import { useOnline } from '../lib/useOnline';

const STATE_STYLE: Record<SeriesSlot['state'], { icon: string; text: string; className: string }> = {
  owned: { icon: '✓', text: 'vorhanden', className: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' },
  missing: { icon: '✗', text: 'fehlt', className: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' },
  gap: { icon: '?', text: 'unbekannt', className: 'bg-stone-200 text-stone-600 dark:bg-stone-800 dark:text-stone-400' },
};

export function SeriesDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const closeDialog = useCallback(() => setConfirmDelete(false), []);
  const [importOpen, setImportOpen] = useState(false);
  const [imported, setImported] = useState<number | null>(null);
  const online = useOnline();
  // null = noch am Laden, undefined = nicht gefunden
  const series = useLiveQuery(async () => (await getSeries(id)) ?? undefined, [id], null);

  if (series === null) return null;
  if (series === undefined) {
    return (
      <>
        <BackLink to="/serien">Serien</BackLink>
        <EmptyState>Diese Serie gibt es nicht (mehr).</EmptyState>
      </>
    );
  }

  const { progress } = series;
  const subtitle = [series.authors.join(', '), SERIES_STATUS_LABELS[series.status]].filter(Boolean).join(' · ');

  return (
    <>
      <BackLink to="/serien">Serien</BackLink>
      <header className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight">{series.name}</h1>
        <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">{subtitle}</p>
        <div className="mt-3">
          <ProgressBar owned={progress.owned} total={progress.total} label={`Fortschritt ${series.name}`} />
        </div>
        {progress.missingNumbers.length > 0 && (
          <p className="mt-2 text-sm font-medium text-missing">
            Es fehlen: {progress.missingNumbers.map((n) => String(n).replace('.', ',')).join(', ')}
          </p>
        )}
        {series.notes && <p className="mt-2 text-sm whitespace-pre-line">{series.notes}</p>}
      </header>

      {progress.slots.length === 0 ? (
        <EmptyState>Noch keine Bände. Ordne unten ein Buch zu oder gib die Anzahl Bände an.</EmptyState>
      ) : (
        <ul aria-label="Bände" className="mb-6 divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
          {progress.slots.map((slot) => (
            <VolumeRow key={slot.key} slot={slot} seriesId={series.id} />
          ))}
        </ul>
      )}

      <div className="mb-6">
        <button type="button" onClick={() => { setImported(null); setImportOpen(true); }} disabled={!online} className={`${buttonClass.secondary} w-full`}>
          Fehlende Bände online suchen
        </button>
        <p role="status" className="mt-1 text-sm text-stone-500 dark:text-stone-400">
          {!online
            ? 'Braucht eine Internetverbindung.'
            : imported !== null && (imported === 1 ? '1 Band übernommen.' : `${imported} Bände übernommen.`)}
        </p>
      </div>

      {importOpen && (
        <SeriesImportDialog
          series={series}
          onClose={() => setImportOpen(false)}
          onImported={(count) => {
            setImportOpen(false);
            setImported(count);
          }}
        />
      )}

      <AssignBookForm series={series} />

      <div className="mt-6 grid gap-3">
        <Link to={`/serien/${series.id}/bearbeiten`} className={buttonClass.secondary}>
          Serie bearbeiten
        </Link>
        <button type="button" onClick={() => setConfirmDelete(true)} className={`${buttonClass.secondary} text-missing`}>
          Serie löschen
        </button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Serie «${series.name}» wirklich löschen?`}
        confirmLabel="Ja, löschen"
        danger
        onConfirm={async () => {
          await deleteSeries(series.id);
          navigate('/serien', { replace: true });
        }}
        onCancel={closeDialog}
      >
        Die Bücher bleiben erhalten.
      </ConfirmDialog>
    </>
  );
}

function VolumeRow({ slot, seriesId }: { slot: SeriesSlot; seriesId: string }) {
  const style = STATE_STYLE[slot.state];
  const band = slot.volumeNumber === null ? '' : String(slot.volumeNumber).replace('.', ',');
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <span className="w-16 shrink-0 text-sm font-semibold tabular-nums">{slot.label}</span>
      <span
        className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${style.className}`}
        aria-label={style.text}
        title={style.text}
      >
        {style.icon}
      </span>
      <span className="min-w-0 flex-1">
        {slot.volumes.length > 0 ? (
          slot.volumes.map((v) => (
            <Link key={v.entryId} to={`/buecher/${v.book.id}`} className="block truncate hover:underline">
              {v.book.title}
            </Link>
          ))
        ) : (
          <span className="text-sm text-stone-500 dark:text-stone-400">nicht erfasst</span>
        )}
      </span>
      {slot.state === 'gap' && (
        <Link
          to={`/buecher/neu?serie=${seriesId}&band=${encodeURIComponent(band)}`}
          className="shrink-0 text-sm font-medium text-accent-strong hover:underline dark:text-accent"
          aria-label={`${slot.label} erfassen`}
        >
          Erfassen
        </Link>
      )}
    </li>
  );
}

/** Ein vorhandenes Buch der Serie zuordnen oder ein neues erfassen */
function AssignBookForm({ series }: { series: SeriesOverview }) {
  const id = useId();
  const books = useLiveQuery(listBooks, []);
  const [bookId, setBookId] = useState('');
  const [band, setBand] = useState('');

  const inSeries = new Set(series.progress.slots.flatMap((s) => s.volumes.map((v) => v.book.id)));
  const candidates = books?.filter((b) => !inSeries.has(b.id)) ?? [];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!bookId) return;
    await addToSeries(series.id, bookId, band);
    setBookId('');
    setBand('');
  };

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-2xl border border-stone-200 p-4 dark:border-stone-800">
      <h2 id={`${id}-title`} className="mb-3 font-semibold">Buch zuordnen</h2>
      {candidates.length > 0 ? (
        <form onSubmit={submit} className="grid grid-cols-[1fr_5rem] gap-3">
          <div>
            <label htmlFor={`${id}-book`} className="mb-1 block text-sm font-medium">Buch</label>
            <select id={`${id}-book`} value={bookId} onChange={(e) => setBookId(e.target.value)} className={inputClass}>
              <option value="">Bitte wählen …</option>
              {candidates.map((b) => (
                <option key={b.id} value={b.id}>{b.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-band`} className="mb-1 block text-sm font-medium">Band</label>
            <input id={`${id}-band`} value={band} onChange={(e) => setBand(e.target.value)} inputMode="decimal" className={inputClass} autoComplete="off" />
          </div>
          <button type="submit" disabled={!bookId} className={`${buttonClass.secondary} col-span-2`}>
            Zuordnen
          </button>
        </form>
      ) : (
        <p className="text-sm text-stone-500 dark:text-stone-400">Alle erfassten Bücher sind bereits zugeordnet.</p>
      )}
      <Link to={`/buecher/neu?serie=${series.id}`} className={`${buttonClass.secondary} mt-3 w-full`}>
        Neues Buch für diese Serie erfassen
      </Link>
    </section>
  );
}
