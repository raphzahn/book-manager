// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BackupSection } from './BackupSection';
import { createBackup, serializeBackup } from '../domain/backup';

// Nur hier: Wiederherstellen verzögern bzw. scheitern lassen
let finish!: (ok: boolean) => void;
vi.mock('../db/backup', () => ({
  exportAllData: vi.fn(),
  replaceAllData: vi.fn(
    () =>
      new Promise<void>((resolve, reject) => {
        finish = (ok) => (ok ? resolve() : reject(new Error('Speicher voll')));
      }),
  ),
}));

const validFile = () =>
  new File([serializeBackup(createBackup({ series: [], works: [], seriesEntries: [], editions: [], copies: [] }, '1.0.0'))], 'b.bookbackup');

async function startRestore() {
  const user = userEvent.setup();
  render(<BackupSection currentBooks={3} currentSeries={1} />);
  await user.upload(screen.getByLabelText('Backup-Datei wählen'), validFile());
  await user.click(await screen.findByRole('button', { name: 'Wiederherstellen' }));
}

describe('BackupSection', () => {
  it('sperrt das Popup während des Wiederherstellens', async () => {
    await startRestore();
    expect(screen.getByRole('button', { name: 'Stelle wieder her …' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeDisabled();
    finish(true);
    expect(await screen.findByRole('status')).toHaveTextContent('wiederhergestellt: 0 Bücher, 0 Serien.');
  });

  it('meldet ein gescheitertes Wiederherstellen und beruhigt: die Daten sind unverändert', async () => {
    await startRestore();
    finish(false);
    expect(await screen.findByRole('alert')).toHaveTextContent('Das Wiederherstellen ist fehlgeschlagen. Deine bisherigen Daten sind unverändert.');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
