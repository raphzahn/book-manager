import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { buttonClass } from './ui';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** Rot hervorgehobene Bestätigung, z. B. für Löschen */
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Bestätigungs-Popup (modal): dunkler Hintergrund, Fokus startet auf «Abbrechen» (sichere Wahl),
 * Esc oder Klick neben das Popup bricht ab, Tab bleibt im Popup, danach geht der Fokus zurück.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Abbrechen',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const id = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
      if (event.key === 'Tab') {
        const buttons = [...dialogRef.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
        const first = buttons[0]!;
        const last = buttons[buttons.length - 1]!;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus();
    };
  }, [open, onCancel]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center" onClick={onCancel}>
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-body`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-stone-900"
      >
        <h2 id={`${id}-title`} className="mb-2 text-lg font-semibold">
          {title}
        </h2>
        <div id={`${id}-body`} className="mb-5 text-sm text-stone-600 dark:text-stone-300">
          {children}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={busy} className={buttonClass.secondary}>
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} className={danger ? buttonClass.danger : buttonClass.primary}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
