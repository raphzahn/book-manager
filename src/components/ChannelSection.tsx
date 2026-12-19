import { useCallback, useEffect, useState } from 'react';
import { db, isActive } from '../db/db';
import { copyFromStable, stableSummary, type CollectionSummary } from '../db/channelCopy';
import { CHANNEL, channelUrls, isChannelCached, setChannelPreference, storageKey, type Channel } from '../lib/channel';
import { useOnline } from '../lib/useOnline';
import { ConfirmDialog } from './ConfirmDialog';
import { buttonClass } from './ui';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const summaryText = ({ books, series }: CollectionSummary) => `${count(books, 'Buch', 'Bücher')}, ${count(series, 'Serie', 'Serien')}`;

/** Wechselt zur Adresse des anderen Kanals (in Tests ersetzbar) */
export type Navigate = (url: string) => void;
// jsdom kann keine Seiten wechseln; den echten Wechsel prüft der Browsertest (beide Versionen zusammen)
/* v8 ignore next */
const defaultNavigate: Navigate = (url) => window.location.assign(url);

interface ChannelSectionProps {
  /** Nicht gelöschte Bücher und Serien dieses Kanals */
  currentBooks: number;
  currentSeries: number;
  channel?: Channel;
  base?: string;
  navigate?: Navigate;
}

/** Einstellungen → «Beta-Version»: wechseln und (in der Beta) die Sammlung erneut übernehmen */
export function ChannelSection({
  currentBooks,
  currentSeries,
  channel = CHANNEL,
  base = import.meta.env.BASE_URL,
  navigate = defaultNavigate,
}: ChannelSectionProps) {
  const urls = channelUrls(base, channel);
  return channel === 'beta' ? (
    <BetaControls urls={urls} navigate={navigate} currentBooks={currentBooks} currentSeries={currentSeries} />
  ) : (
    <StableControls betaUrl={urls.beta} navigate={navigate} />
  );
}

function StableControls({ betaUrl, navigate }: { betaUrl: string; navigate: Navigate }) {
  const online = useOnline();
  const [cached, setCached] = useState(false);

  useEffect(() => {
    void isChannelCached(betaUrl).then(setCached);
  }, [betaUrl]);

  const reachable = online || cached;

  return (
    <>
      <p className="mb-2 text-sm text-stone-500 dark:text-stone-400">
        In der Beta-Version siehst du neue Funktionen, bevor sie hier erscheinen. Sie kann noch Fehler haben.
      </p>
      <p className="mb-3 text-sm text-stone-500 dark:text-stone-400">
        Die Beta hat eigene Daten: Beim ersten Öffnen kannst du deine Sammlung hineinkopieren. Was du in der Beta änderst, bleibt
        in der Beta. Die App öffnet danach immer die Beta, bis du in deren Einstellungen zurückwechselst.
      </p>
      {!reachable && (
        <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Für den ersten Wechsel zur Beta braucht es eine Internetverbindung.
        </p>
      )}
      <button
        type="button"
        disabled={!reachable}
        onClick={() => {
          setChannelPreference('beta');
          navigate(betaUrl);
        }}
        className={`${buttonClass.secondary} w-full`}
      >
        Zur Beta-Version wechseln
      </button>
    </>
  );
}

interface BetaControlsProps {
  urls: { stable: string; beta: string };
  navigate: Navigate;
  currentBooks: number;
  currentSeries: number;
}

function BetaControls({ urls, navigate, currentBooks, currentSeries }: BetaControlsProps) {
  const [stable, setStable] = useState<CollectionSummary | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const cancel = useCallback(() => setAsking(false), []);

  const ask = async () => {
    setMessage(null);
    let summary: CollectionSummary;
    try {
      summary = await stableSummary();
    } catch {
      setMessage({ ok: false, text: 'Die Daten der stabilen Version konnten nicht gelesen werden.' });
      return;
    }
    if (summary.books === 0 && summary.series === 0) {
      setMessage({ ok: false, text: 'Die stabile Version hat keine Bücher und Serien, die übernommen werden könnten.' });
      return;
    }
    setStable(summary);
    setAsking(true);
  };

  const copy = async () => {
    setBusy(true);
    try {
      const result = await copyFromStable();
      setMessage(result ? { ok: true, text: `✓ Sammlung übernommen: ${summaryText(result)}.` } : null);
    } catch {
      setMessage({ ok: false, text: 'Die Übernahme ist fehlgeschlagen. Die Daten der Beta sind unverändert.' });
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  return (
    <>
      <p className="mb-3 text-sm text-stone-500 dark:text-stone-400">
        Du nutzt die Beta-Version mit eigenen Daten. Die stabile Version und ihre Daten bleiben unverändert.
      </p>
      <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
        Was du in der Beta erfasst oder änderst, bleibt beim Zurückwechseln hier. Zum Mitnehmen: oben ein Backup speichern und
        es in der stabilen Version wiederherstellen.
      </p>

      {message && (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={`mb-3 rounded-xl p-3 text-sm ${
            message.ok ? 'bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-300' : 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300'
          }`}
        >
          {message.text}
        </p>
      )}

      <div className="grid gap-3">
        <button
          type="button"
          onClick={() => {
            setChannelPreference('stable');
            navigate(urls.stable);
          }}
          className={`${buttonClass.secondary} w-full`}
        >
          Zurück zur stabilen Version
        </button>
        <button type="button" onClick={ask} className={`${buttonClass.secondary} w-full`}>
          Sammlung erneut übernehmen …
        </button>
      </div>

      <ConfirmDialog
        open={asking}
        title="Daten der Beta ersetzen?"
        confirmLabel={busy ? 'Übernehme …' : 'Ersetzen'}
        danger
        busy={busy}
        onConfirm={copy}
        onCancel={cancel}
      >
        Die Daten der Beta ({summaryText({ books: currentBooks, series: currentSeries })}) werden durch die Sammlung der stabilen
        Version ({stable && summaryText(stable)}) ersetzt. Das kann nicht rückgängig gemacht werden.
      </ConfirmDialog>
    </>
  );
}

/** Merkt sich, dass die Übernahme beim ersten Start schon angeboten wurde */
export const COPY_OFFERED_KEY = storageKey('copy-offered', 'beta');

function wasOffered(): boolean {
  try {
    return localStorage.getItem(COPY_OFFERED_KEY) === '1';
  } catch {
    return false;
  }
}

function markOffered(): void {
  try {
    localStorage.setItem(COPY_OFFERED_KEY, '1');
  } catch {
    // Ohne Speicher erscheint das Angebot beim nächsten Start erneut, solange die Beta leer ist
  }
}

/**
 * Beta, erster Start: Ist die Beta noch leer und hat die stabile Version Daten,
 * bietet ein Popup an, die Sammlung zu kopieren. Das Angebot kommt nur einmal.
 */
export function BetaWelcome({ channel = CHANNEL }: { channel?: Channel }) {
  const [stable, setStable] = useState<CollectionSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (channel !== 'beta' || wasOffered()) return;
    let cancelled = false;
    void (async () => {
      const [works, series] = await Promise.all([db.works.filter(isActive).count(), db.series.filter(isActive).count()]);
      if (works > 0 || series > 0) return markOffered();
      const summary = await stableSummary();
      if (summary.books === 0 && summary.series === 0) return markOffered();
      if (!cancelled) setStable(summary);
    })().catch(() => {
      // Kann die stabile Version nicht gelesen werden, startet die Beta einfach leer
    });
    return () => {
      cancelled = true;
    };
  }, [channel]);

  const decline = useCallback(() => {
    markOffered();
    setStable(null);
  }, []);

  const accept = async () => {
    setBusy(true);
    try {
      const result = await copyFromStable();
      setMessage(result ? { ok: true, text: `✓ Sammlung übernommen: ${summaryText(result)}.` } : null);
    } catch {
      setMessage({ ok: false, text: 'Die Übernahme ist fehlgeschlagen. Du kannst es in den Einstellungen erneut versuchen.' });
    } finally {
      markOffered();
      setBusy(false);
      setStable(null);
    }
  };

  return (
    <>
      {message && (
        <div
          role={message.ok ? 'status' : 'alert'}
          className={`mb-4 flex items-start justify-between gap-3 rounded-xl p-3 text-sm ${
            message.ok ? 'bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-300' : 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-300'
          }`}
        >
          <span>{message.text}</span>
          <button type="button" onClick={() => setMessage(null)} className="font-semibold underline">
            Schliessen
          </button>
        </div>
      )}
      <ConfirmDialog
        open={stable !== null}
        title="Sammlung übernehmen?"
        cancelLabel="Leer starten"
        confirmLabel={busy ? 'Übernehme …' : 'Übernehmen'}
        busy={busy}
        onConfirm={accept}
        onCancel={decline}
      >
        Willkommen in der Beta-Version! Sie hat eigene Daten. Soll deine Sammlung aus der stabilen Version (
        {stable && summaryText(stable)}) hierher kopiert werden? Was du in der Beta änderst, wirkt sich nicht auf die stabile
        Version aus.
      </ConfirmDialog>
    </>
  );
}

/** Schild oben in der Beta, damit man die Versionen nicht verwechselt */
export function BetaBadge({ channel = CHANNEL }: { channel?: Channel }) {
  if (channel !== 'beta') return null;
  return (
    <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-violet-700 px-3 py-1 text-xs font-semibold text-white">
      BETA <span className="font-normal">· Version {__APP_VERSION__}</span>
    </p>
  );
}
