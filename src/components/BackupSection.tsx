import { useRef, useState, type ChangeEvent } from 'react';
import { exportAllData, replaceAllData } from '../db/backup';
import { BACKUP_EXTENSION, backupFileName, createBackup, parseBackup, serializeBackup, type BackupFile, type BackupSummary } from '../domain/backup';
import { canShareFile, daysSince, downloadFile, lastBackupDate, makeBackupFile, rememberBackup, shareFile } from '../lib/backupFile';
import { ConfirmDialog } from './ConfirmDialog';
import { buttonClass } from './ui';

/** Ab so vielen Tagen erinnert die App an ein neues Backup */
export const BACKUP_REMINDER_DAYS = 30;

const formatDate = (date: Date) => date.toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
const books = (n: number) => `${n} ${n === 1 ? 'Buch' : 'Bücher'}`;
const series = (n: number) => `${n} ${n === 1 ? 'Serie' : 'Serien'}`;

type Message = { kind: 'ok' | 'error'; text: string } | null;

/** Backup speichern, teilen und wiederherstellen (in den Einstellungen) */
export function BackupSection({ currentBooks, currentSeries }: { currentBooks: number; currentSeries: number }) {
  const [last, setLast] = useState(lastBackupDate);
  const [message, setMessage] = useState<Message>(null);
  const [pending, setPending] = useState<{ backup: BackupFile; summary: BackupSummary } | null>(null);
  const [busy, setBusy] = useState(false);
  const [shareSupported] = useState(() => canShareFile(makeBackupFile('', `test${BACKUP_EXTENSION}`)));
  const fileInput = useRef<HTMLInputElement>(null);

  const buildFile = async () =>
    makeBackupFile(serializeBackup(createBackup(await exportAllData(), __APP_VERSION__)), backupFileName());

  const markSaved = (fileName: string) => {
    const now = new Date();
    rememberBackup(now);
    setLast(now);
    setMessage({ kind: 'ok', text: `✓ Backup gespeichert: ${fileName}` });
  };

  const save = async () => {
    const file = await buildFile();
    downloadFile(file);
    markSaved(file.name);
  };

  const share = async () => {
    const file = await buildFile();
    const outcome = await shareFile(file);
    if (outcome === 'shared') markSaved(file.name);
    if (outcome === 'failed') {
      setMessage({ kind: 'error', text: 'Das Teilen hat nicht geklappt. Speichere das Backup stattdessen als Datei.' });
    }
  };

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // dieselbe Datei kann erneut gewählt werden
    if (!file) return;
    const result = parseBackup(await file.text());
    if (!result.ok) {
      setMessage({ kind: 'error', text: result.error });
      return;
    }
    setMessage(null);
    setPending({ backup: result.backup, summary: result.summary });
  };

  const restore = async () => {
    const { backup, summary } = pending!;
    setBusy(true);
    try {
      await replaceAllData(backup.data);
      setMessage({
        kind: 'ok',
        text: `✓ Backup vom ${formatDate(new Date(summary.createdAt))} wiederhergestellt: ${books(summary.books)}, ${series(summary.series)}.`,
      });
    } catch {
      setMessage({ kind: 'error', text: 'Das Wiederherstellen ist fehlgeschlagen. Deine bisherigen Daten sind unverändert.' });
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  const overdue = last !== null && daysSince(last) >= BACKUP_REMINDER_DAYS;

  return (
    <>
      <p className="mb-3 text-sm text-stone-500 dark:text-stone-400">
        Speichert alle Bücher und Serien in einer Datei ({BACKUP_EXTENSION}). Lege sie z. B. in deiner Cloud ab – damit
        kannst du alles wiederherstellen, auch auf einem neuen Handy.
      </p>

      <p className={`mb-3 text-sm ${overdue || !last ? 'font-medium text-accent-strong dark:text-accent' : ''}`}>
        {last
          ? `Letztes Backup: ${formatDate(last)}${overdue ? ' – Zeit für ein neues Backup.' : ''}`
          : 'Noch kein Backup auf diesem Gerät gespeichert.'}
      </p>

      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`mb-3 rounded-xl p-3 text-sm ${message.kind === 'ok' ? 'bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-300' : 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300'}`}
        >
          {message.text}
        </p>
      )}

      <div className="grid gap-3">
        <button type="button" onClick={() => void save()} className={buttonClass.primary}>
          Als Datei speichern
        </button>
        {shareSupported && (
          <button type="button" onClick={() => void share()} className={buttonClass.secondary}>
            Teilen … (z. B. Google Drive)
          </button>
        )}
        <button type="button" onClick={() => fileInput.current?.click()} className={buttonClass.secondary}>
          Backup wiederherstellen …
        </button>
        <input
          ref={fileInput}
          type="file"
          accept={`${BACKUP_EXTENSION},.json,application/json`}
          onChange={(e) => void chooseFile(e)}
          aria-label="Backup-Datei wählen"
          className="hidden"
        />
      </div>

      <ConfirmDialog
        open={pending !== null}
        title="Backup wiederherstellen?"
        confirmLabel={busy ? 'Stelle wieder her …' : 'Wiederherstellen'}
        danger
        busy={busy}
        onConfirm={() => void restore()}
        onCancel={() => setPending(null)}
      >
        {pending && (
          <>
            Der aktuelle Stand ({books(currentBooks)}, {series(currentSeries)}) wird durch das Backup vom{' '}
            {formatDate(new Date(pending.summary.createdAt))} ({books(pending.summary.books)}, {series(pending.summary.series)})
            ersetzt. Das kann nicht rückgängig gemacht werden.
          </>
        )}
      </ConfirmDialog>
    </>
  );
}
