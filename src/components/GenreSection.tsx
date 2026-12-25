import { useCallback, useId, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listBooks, renameGenre } from '../db/books';
import { ConfirmDialog } from './ConfirmDialog';
import { inputClass } from './ui';

type Action = { kind: 'rename' | 'remove'; genre: string; count: number };

/** Verwendete Genres mit Anzahl Bücher, alphabetisch */
async function genreCounts(): Promise<[string, number][]> {
  const counts = new Map<string, number>();
  for (const { genre } of await listBooks()) if (genre) counts.set(genre, (counts.get(genre) ?? 0) + 1);
  return [...counts].sort(([a], [b]) => a.localeCompare(b, 'de', { sensitivity: 'base' }));
}

const books = (n: number) => (n === 1 ? '1 Buch' : `${n} Bücher`);

/** Genres umbenennen, zusammenlegen oder entfernen – jeweils für alle Bücher auf einmal */
export function GenreSection() {
  const id = useId();
  const genres = useLiveQuery(genreCounts, []);
  const [action, setAction] = useState<Action | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const close = useCallback(() => setAction(null), []);

  if (!genres) return null;

  const target = name.trim().replace(/\s+/g, ' ');
  const mergeWith = action?.kind === 'rename' && target !== action.genre ? genres.find(([g]) => g === target) : undefined;

  const confirm = async (action: Action) => {
    const to = action.kind === 'remove' ? '' : target;
    // Leer oder unverändert: nichts zu tun
    if (action.kind === 'rename' && (!to || to === action.genre)) return close();
    setBusy(true);
    try {
      await renameGenre(action.genre, to);
      setMessage(to ? `«${action.genre}» heisst jetzt «${to}» (${books(action.count)}).` : `«${action.genre}» wurde bei ${books(action.count)} entfernt.`);
      setAction(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="mb-3 text-sm text-stone-500 dark:text-stone-400">
        Genres, die deine Bücher haben. Umbenennen und Entfernen gilt für alle Bücher mit diesem Genre. Die festen Vorschläge (Fantasy,
        Science-Fiction …) bleiben im Formular immer auswählbar.
      </p>
      {message && (
        <p role="status" className="mb-3 rounded-xl bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
          ✓ {message}
        </p>
      )}
      {genres.length === 0 ? (
        <p className="text-sm text-stone-500 dark:text-stone-400">Noch kein Buch hat ein Genre.</p>
      ) : (
        <ul aria-label="Genres" className="divide-y divide-stone-100 dark:divide-stone-800">
          {genres.map(([genre, count]) => (
            <li key={genre} className="flex items-center gap-2 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate font-medium">{genre}</span>
              <span className="shrink-0 text-stone-500 tabular-nums dark:text-stone-400">{books(count)}</span>
              <button
                type="button"
                onClick={() => { setName(genre); setMessage(''); setAction({ kind: 'rename', genre, count }); }}
                aria-label={`«${genre}» umbenennen`}
                className="min-h-11 shrink-0 px-2 font-medium text-accent-strong dark:text-accent"
              >
                Umbenennen
              </button>
              <button
                type="button"
                onClick={() => { setMessage(''); setAction({ kind: 'remove', genre, count }); }}
                aria-label={`«${genre}» entfernen`}
                className="min-h-11 shrink-0 px-2 font-medium text-missing"
              >
                Entfernen
              </button>
            </li>
          ))}
        </ul>
      )}

      {action?.kind === 'rename' && (
        <ConfirmDialog
          open
          title={`Genre «${action.genre}» umbenennen`}
          confirmLabel="Umbenennen"
          busy={busy}
          onConfirm={() => void confirm(action)}
          onCancel={close}
        >
          <label htmlFor={`${id}-name`} className="mb-1 block font-medium">Neuer Name</label>
          <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} autoComplete="off" />
          <p className="mt-2">
            {mergeWith
              ? `«${target}» gibt es schon (${books(mergeWith[1])}). Die beiden Genres werden zusammengelegt.`
              : `Gilt für ${books(action.count)}.`}
          </p>
        </ConfirmDialog>
      )}

      {action?.kind === 'remove' && (
        <ConfirmDialog
          open
          title={`Genre «${action.genre}» entfernen?`}
          confirmLabel="Ja, entfernen"
          danger
          busy={busy}
          onConfirm={() => void confirm(action)}
          onCancel={close}
        >
          {`${books(action.count)} ${action.count === 1 ? 'verliert' : 'verlieren'} das Genre. Die Bücher selbst bleiben erhalten.`}
        </ConfirmDialog>
      )}
    </>
  );
}
