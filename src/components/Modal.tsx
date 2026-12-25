import { useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useModal } from '../lib/useModal';

/** Popup über der Seite mit Titelzeile und «Schliessen»; nur der Inhalt scrollt */
export function Modal({ label, title, onClose, children }: { label: string; title: ReactNode; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useModal(true, dialogRef, closeRef, onClose);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-2xl bg-white p-4 text-sm shadow-xl dark:bg-stone-900"
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="font-semibold">{title}</p>
          <button ref={closeRef} type="button" onClick={onClose} className="font-semibold underline">
            Schliessen
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
