import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { importVolumes, type SeriesOverview } from '../db/series';
import { planImport, yearOf, type ImportCandidate } from '../domain/seriesImport';
import { formatVolume } from '../domain/seriesStatus';
import { searchSeries, seriesVolumes, type OnlineSeries } from '../lookup/inventaire';
import type { LookupOptions } from '../lookup/types';
import { Modal } from './Modal';
import { buttonClass, inputClass } from './ui';

type PreviewStep = { kind: 'preview'; online: OnlineSeries; candidates: ImportCandidate[]; selected: Set<string> };
type Step = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'choose'; found: OnlineSeries[] } | PreviewStep;

const TIMEOUT_MS = 10_000;

function errorMessage(error: unknown): string {
  if (error instanceof TypeError) return 'Keine Verbindung zu Inventaire. Bitte später erneut versuchen.';
  if (error instanceof DOMException && error.name === 'AbortError') return 'Zeitüberschreitung – Inventaire antwortet nicht. Bitte später erneut versuchen.';
  return 'Inventaire ist gerade nicht erreichbar. Bitte später erneut versuchen.';
}

/**
 * Popup: Serie bei Inventaire suchen, auswählen, Bände prüfen und als gesuchte Bücher übernehmen.
 * onImported bekommt die Anzahl übernommener Bände.
 */
export function SeriesImportDialog({ series, onClose, onImported }: { series: SeriesOverview; onClose: () => void; onImported: (count: number) => void }) {
  const id = useId();
  const [query, setQuery] = useState(series.name);
  const [step, setStep] = useState<Step>({ kind: 'loading' });
  const [saving, setSaving] = useState(false);
  // Nur die Antwort der letzten Anfrage zählt (z. B. nach erneutem Suchen oder Schliessen)
  const request = useRef(0);

  const run = async <T,>(task: (options: LookupOptions) => Promise<T>, done: (value: T) => Step) => {
    const mine = ++request.current;
    setStep({ kind: 'loading' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let next: Step;
    try {
      next = done(await task({ signal: controller.signal }));
    } catch (error) {
      next = { kind: 'error', message: errorMessage(error) };
    } finally {
      clearTimeout(timer);
    }
    if (mine === request.current) setStep(next);
  };

  const search = (name: string) => run((o) => searchSeries(name, o), (found): Step => ({ kind: 'choose', found }));

  const choose = (online: OnlineSeries) =>
    run(
      (o) => seriesVolumes(online.uri, o),
      (volumes): Step => {
        const candidates = planImport(volumes, series.progress.slots, new Date().toISOString().slice(0, 10));
        return { kind: 'preview', online, candidates, selected: new Set(candidates.filter((c) => c.selected).map((c) => c.volume.uri)) };
      },
    );

  useEffect(() => {
    void search(series.name);
    return () => void ++request.current;
    // Nur beim Öffnen
  }, []);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    if (query.trim()) void search(query);
  };

  const toggle = (preview: PreviewStep, uri: string) => {
    const selected = new Set(preview.selected);
    if (!selected.delete(uri)) selected.add(uri);
    setStep({ ...preview, selected });
  };

  const adopt = async (preview: PreviewStep) => {
    const chosen = preview.candidates.filter((c) => preview.selected.has(c.volume.uri)).map((c) => c.volume);
    setSaving(true);
    try {
      await importVolumes(series.id, series.authors, chosen.map((v) => ({ title: v.title, volumeLabel: v.volumeLabel, year: yearOf(v.date) })));
      onImported(chosen.length);
    } catch {
      // Die Transaktion legt dann gar nichts an
      setStep({ kind: 'error', message: 'Die Bände konnten nicht gespeichert werden. Es wurde nichts geändert.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal label="Bände online suchen" title="Bände online suchen" onClose={onClose}>
      <form onSubmit={submitSearch} className="mb-3 flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={`${id}-q`} className="mb-1 block font-medium">Serie bei Inventaire suchen</label>
          <input id={`${id}-q`} value={query} onChange={(e) => setQuery(e.target.value)} className={inputClass} autoComplete="off" enterKeyHint="search" />
        </div>
        <button type="submit" disabled={!query.trim() || step.kind === 'loading'} className={buttonClass.secondary}>
          Suchen
        </button>
      </form>

      <div className="min-h-0 overflow-y-auto overscroll-contain" aria-live="polite">
        {step.kind === 'loading' && <p>Suche bei Inventaire …</p>}
        {step.kind === 'error' && <p>{step.message}</p>}
        {step.kind === 'choose' &&
          (step.found.length === 0 ? (
            <p>Keine Serie gefunden. Versuche den Originaltitel, oft auf Englisch (z. B. «Stormlight Archive»).</p>
          ) : (
            <>
              <p className="mb-1 text-stone-500 dark:text-stone-400">Welche Serie ist es?</p>
              <ul className="divide-y divide-stone-200 dark:divide-stone-800">
                {step.found.map((s) => (
                  <li key={s.uri}>
                    <button type="button" onClick={() => void choose(s)} className="w-full py-2 text-left">
                      <span className="block font-medium">{s.name}</span>
                      {s.description && <span className="block text-stone-500 dark:text-stone-400">{s.description}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ))}
        {step.kind === 'preview' && <Preview step={step} onToggle={(uri) => toggle(step, uri)} />}
      </div>

      {step.kind === 'preview' && (
        <div className="mt-3 grid grid-cols-[auto_1fr] gap-3">
          <button type="button" onClick={() => void search(query)} disabled={saving} className={buttonClass.secondary}>
            Andere Serie
          </button>
          <button type="button" onClick={() => void adopt(step)} disabled={saving || step.selected.size === 0} className={buttonClass.primary}>
            {step.selected.size === 1 ? '1 Band übernehmen' : `${step.selected.size} Bände übernehmen`}
          </button>
        </div>
      )}
    </Modal>
  );
}

function Preview({ step, onToggle }: { step: PreviewStep; onToggle: (uri: string) => void }) {
  if (step.candidates.length === 0) return <p>Zu «{step.online.name}» kennt Inventaire keine Bände.</p>;
  return (
    <>
      <p className="mb-2 font-medium">{step.online.name}</p>
      <p className="mb-2 rounded-lg bg-amber-50 p-2 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
        Die Nummern folgen der Originalausgabe. Deutsche Ausgaben sind manchmal anders aufgeteilt – bitte prüfen. Übernommene Bände erscheinen als «fehlt».
      </p>
      <ul aria-label="Bände aus Inventaire" className="divide-y divide-stone-200 dark:divide-stone-800">
        {step.candidates.map(({ volume, present, note }) => (
          <li key={volume.uri}>
            <label className={`flex items-start gap-3 py-2 ${present ? 'opacity-60' : ''}`}>
              <input
                type="checkbox"
                checked={step.selected.has(volume.uri)}
                disabled={present}
                onChange={() => onToggle(volume.uri)}
                className="mt-1 size-4 accent-accent"
              />
              <span className="min-w-0">
                <span className="block">
                  <span className="font-semibold tabular-nums">{formatVolume(volume.volumeNumber)}</span> {volume.title}
                  {yearOf(volume.date) !== null && <span className="text-stone-500 dark:text-stone-400"> ({yearOf(volume.date)})</span>}
                </span>
                {note && <span className="block text-xs text-stone-500 dark:text-stone-400">{note}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}
