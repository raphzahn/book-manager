import { useCallback, useState } from 'react';
import { clearAllData } from '../db/db';
import { ConfirmDialog } from './ConfirmDialog';
import { buttonClass } from './ui';

/** «Datenbank leeren»: Die Sicherheitsabfrage erscheint als Popup und muss bestätigt werden. */
export function ClearDatabase({ books, series }: { books: number; series: number }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const empty = books === 0 && series === 0;
  const cancel = useCallback(() => setAsking(false), []);

  const clear = async () => {
    setBusy(true);
    try {
      await clearAllData();
      setDone(true);
      setAsking(false);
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

      <ConfirmDialog
        open={asking}
        title="Wirklich alle Daten löschen?"
        confirmLabel={busy ? 'Lösche …' : 'Alles löschen'}
        danger
        busy={busy}
        onConfirm={clear}
        onCancel={cancel}
      >
        {books} {books === 1 ? 'Buch' : 'Bücher'} und {series} {series === 1 ? 'Serie' : 'Serien'} werden endgültig gelöscht.
        Das kann nicht rückgängig gemacht werden. Speichere vorher ein Backup, wenn du die Daten behalten möchtest.
      </ConfirmDialog>
    </>
  );
}
