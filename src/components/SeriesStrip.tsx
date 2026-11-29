import type { SeriesSlot } from '../domain/seriesStatus';

const STYLE: Record<SeriesSlot['state'], { mark: string; text: string; className: string }> = {
  owned: { mark: '✓', text: 'vorhanden', className: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' },
  missing: { mark: '✗', text: 'fehlt', className: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' },
  gap: { mark: '?', text: 'unbekannt', className: 'bg-stone-200 text-stone-600 dark:bg-stone-800 dark:text-stone-400' },
};

/** Kompakte Bandleiste: ein Kästchen pro Band, der hervorgehobene Band mit Rahmen */
export function SeriesStrip({ slots, highlight }: { slots: SeriesSlot[]; highlight?: string }) {
  return (
    <ul aria-label="Bände der Serie" className="flex flex-wrap gap-1">
      {slots.map((slot) => {
        const style = STYLE[slot.state];
        const number = slot.volumeNumber === null ? '–' : String(slot.volumeNumber).replace('.', ',');
        const current = slot.label === highlight;
        return (
          <li
            key={slot.key}
            aria-label={`${slot.label}: ${style.text}${current ? ' (dieses Buch)' : ''}`}
            aria-current={current ? 'true' : undefined}
            className={`flex h-7 min-w-9 items-center justify-center gap-0.5 rounded-md px-1 text-xs font-semibold tabular-nums ${style.className} ${current ? 'ring-2 ring-accent ring-offset-1 dark:ring-offset-stone-950' : ''}`}
          >
            <span>{number}</span>
            <span aria-hidden="true">{style.mark}</span>
          </li>
        );
      })}
    </ul>
  );
}
