// @vitest-environment jsdom
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmDialog } from './ConfirmDialog';

/** Knopf, der das Popup öffnet – wie in der App */
function Example({ danger = true, onConfirm = vi.fn() }: { danger?: boolean; onConfirm?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Öffnen</button>
      <ConfirmDialog
        open={open}
        title="Wirklich?"
        confirmLabel="Ja"
        danger={danger}
        onConfirm={() => {
          onConfirm();
          setOpen(false);
        }}
        onCancel={() => setOpen(false)}
      >
        Erklärung
      </ConfirmDialog>
    </>
  );
}

async function openDialog(props?: Parameters<typeof Example>[0]) {
  const user = userEvent.setup();
  render(<Example {...props} />);
  await user.click(screen.getByRole('button', { name: 'Öffnen' }));
  return user;
}

describe('ConfirmDialog', () => {
  it('ist geschlossen unsichtbar', () => {
    render(<Example />);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('öffnet als modales Popup mit Titel und Erklärung, Fokus auf «Abbrechen»', async () => {
    await openDialog();
    const dialog = screen.getByRole('alertdialog', { name: 'Wirklich?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Erklärung');
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toHaveFocus();
  });

  it('bestätigt per Knopf', async () => {
    const onConfirm = vi.fn();
    const user = await openDialog({ onConfirm });
    await user.click(screen.getByRole('button', { name: 'Ja' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('bricht mit Esc ab und gibt den Fokus an den auslösenden Knopf zurück', async () => {
    const onConfirm = vi.fn();
    const user = await openDialog({ onConfirm });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Öffnen' })).toHaveFocus();
  });

  it('bricht beim Tippen neben das Popup ab, aber nicht beim Tippen ins Popup', async () => {
    const user = await openDialog();
    await user.click(screen.getByText('Erklärung'));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await user.click(screen.getByRole('alertdialog').parentElement!);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('hält den Fokus mit Tab und Shift+Tab im Popup', async () => {
    const user = await openDialog();
    const cancel = screen.getByRole('button', { name: 'Abbrechen' });
    const confirm = screen.getByRole('button', { name: 'Ja' });
    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();
    await user.tab({ shift: true });
    expect(cancel).toHaveFocus();
    await user.keyboard('a');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('nutzt für normale Bestätigungen die Akzentfarbe statt Rot', async () => {
    await openDialog({ danger: false });
    expect(screen.getByRole('button', { name: 'Ja' }).className).toContain('bg-accent');
    expect(screen.getByRole('button', { name: 'Ja' }).className).not.toContain('bg-missing');
  });
});
