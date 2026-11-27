// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ClearDatabase } from './ClearDatabase';

// Nur hier: Löschen verzögern, um den «Lösche …»-Zustand zu prüfen
let finish!: () => void;
vi.mock('../db/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../db/db')>()),
  clearAllData: vi.fn(() => new Promise<void>((resolve) => (finish = resolve))),
}));

describe('ClearDatabase', () => {
  it('sperrt beide Knöpfe im Popup, solange gelöscht wird', async () => {
    const user = userEvent.setup();
    render(<ClearDatabase books={1} series={1} />);
    await user.click(screen.getByRole('button', { name: 'Datenbank leeren …' }));
    await user.click(screen.getByRole('button', { name: 'Alles löschen' }));
    expect(screen.getByRole('button', { name: 'Lösche …' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeDisabled();
    finish();
    expect(await screen.findByRole('status')).toHaveTextContent('Die Datenbank wurde geleert.');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
