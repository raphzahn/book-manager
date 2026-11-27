/** Fortschrittsbalken «4/6 vorhanden» – barrierefrei als progressbar ausgezeichnet */
export function ProgressBar({ owned, total, label }: { owned: number; total: number; label: string }) {
  const percent = total === 0 ? 0 : Math.round((owned / total) * 100);
  const complete = total > 0 && owned === total;
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={owned}
        aria-valuetext={`${owned} von ${total} vorhanden`}
        className="h-2.5 flex-1 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800"
      >
        <div className={`h-full rounded-full ${complete ? 'bg-owned' : 'bg-accent'}`} style={{ width: `${percent}%` }} />
      </div>
      <span className="shrink-0 text-sm font-semibold tabular-nums">
        {owned}/{total}
      </span>
    </div>
  );
}
