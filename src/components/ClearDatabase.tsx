import { useId, useState } from 'react';
import { clearAllData } from '../db/db';
import { buttonClass, inputClass } from './ui';

/** Wort, das zur Bestätigung eingetippt werden muss */
export const CONFIRM_WORD = 'LÖSCHEN';

/**
 * «Datenbank leeren» mit Sicherheitsabfrage: Erst nach Klick erscheint die Rückfrage,
 * und der endgültige Knopf wird erst aktiv, wenn LÖSCHEN eingetippt wurde.
 */
export function ClearDatabase({ books, series }: { books: number; series: number }) {
  const id = useId();
  const [asking, setAsking] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const confirmed = confirmText.trim().toLocaleUpperCase('de') === CONFIRM_WORD;
  const empty = books === 0 && series === 0;

  const cancel = () => {
    setAsking(false);
    setConfirmText('');
  };

  const clear = async () => {
    setBusy(true);
    try {
      await clearAllData();
      setDone(true);
      cancel();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="mb-3 text-sm text-stone-500 dark:text-stone-400">
        Löscht alle Bücher, Serien, Ausgaben und Exemplare auf diesem Gerät.
      </p>

      {done && (
        <p role="status" className="mb-3 rounded-xl bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
          ✓ Die Datenbank wurde geleert.
        </p>
      )}

      {!asking ? (
        <button
          type="button"
          onClick={() => {
            setDone(false);
            setAsking(true);
          }}
          disabled={empty}
          className={`${buttonClass.secondary} w-full text-missing`}
        >
          {empty ? 'Die Datenbank ist leer' : 'Datenbank leeren …'}
        </button>
      ) : (
        <div role="alertdialog" aria-labelledby={`${id}-question`} aria-describedby={`${id}-details`} className="rounded-2xl border border-red-300 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
          <p id={`${id}-question`} className="mb-1 font-semibold">
            Wirklich alle Daten löschen?
          </p>
          <p id={`${id}-details`} className="mb-3 text-sm">
            {books} {books === 1 ? 'Buch' : 'Bücher'} und {series} {series === 1 ? 'Serie' : 'Serien'} werden endgültig gelöscht.
            Das kann nicht rückgängig gemacht werden, und es gibt noch kein Backup.
          </p>
          <label htmlFor={`${id}-confirm`} className="mb-1 block text-sm font-medium">
            Zur Bestätigung <strong>{CONFIRM_WORD}</strong> eintippen
          </label>
          <input
            id={`${id}-confirm`}
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            className={`${inputClass} mb-3`}
          />
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={cancel} className={buttonClass.secondary}>
              Abbrechen
            </button>
            <button type="button" onClick={clear} disabled={!confirmed || busy} className={`${buttonClass.danger} text-sm whitespace-nowrap`}>
              {busy ? 'Lösche …' : 'Endgültig löschen'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
