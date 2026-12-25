import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, isActive } from '../db/db';
import { ClearDatabase } from '../components/ClearDatabase';
import { InstallSection } from '../components/InstallApp';
import { BackupSection } from '../components/BackupSection';
import { GenreSection } from '../components/GenreSection';
import { ChannelSection } from '../components/ChannelSection';
import { CHANNEL } from '../lib/channel';
import { PageHeader } from '../components/PageHeader';
import { formatBytes, getStorageInfo, requestPersistentStorage, type StorageInfo } from '../lib/storage';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-stone-500 dark:text-stone-400">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function SettingsPage() {
  const [storage, setStorage] = useState<StorageInfo | null>(null);

  useEffect(() => {
    void getStorageInfo().then(setStorage);
  }, []);

  const counts = useLiveQuery(async () => {
    const [works, series, editions, copies] = await Promise.all([
      db.works.filter(isActive).count(),
      db.series.filter(isActive).count(),
      db.editions.filter(isActive).count(),
      db.copies.filter(isActive).count(),
    ]);
    return { works, series, editions, copies };
  }, []);

  // Anzahl sichtbarer (nicht gelöschter) Bücher und Serien für die Sicherheitsabfrage
  const active = useLiveQuery(async () => {
    const [works, series] = await Promise.all([db.works.filter(isActive).count(), db.series.filter(isActive).count()]);
    return { works, series };
  }, []);

  const handlePersist = async () => {
    await requestPersistentStorage();
    setStorage(await getStorageInfo());
  };

  return (
    <>
      <PageHeader title="Einstellungen" />

      <Card title="App installieren">
        <InstallSection />
      </Card>

      <Card title="Datenbank">
        <dl className="divide-y divide-stone-100 dark:divide-stone-800">
          <Row label="Bücher" value={String(counts?.works ?? '–')} />
          <Row label="Serien" value={String(counts?.series ?? '–')} />
          <Row label="Ausgaben" value={String(counts?.editions ?? '–')} />
          <Row label="Exemplare" value={String(counts?.copies ?? '–')} />
        </dl>
      </Card>

      <Card title="Speicher">
        {storage && !storage.supported && (
          <p className="text-sm text-stone-500">Dieser Browser meldet keine Speicherinformationen.</p>
        )}
        {storage?.supported && (
          <>
            <dl className="divide-y divide-stone-100 dark:divide-stone-800">
              <Row label="Dauerhaft gespeichert" value={storage.persisted ? 'Ja' : 'Nein'} />
              <Row label="Belegt" value={formatBytes(storage.usageBytes)} />
              <Row label="Verfügbar" value={formatBytes(storage.quotaBytes)} />
            </dl>
            {!storage.persisted && (
              <>
                <p className="mt-3 text-sm text-stone-500 dark:text-stone-400">
                  Deine Bücher liegen nur auf diesem Gerät. Ohne Freigabe darf der Browser sie von selbst löschen, z. B. wenn
                  der Speicher knapp wird. Mit dauerhaftem Speicher passiert das nicht.
                </p>
                <button
                  type="button"
                  onClick={handlePersist}
                  className="mt-3 h-11 w-full rounded-xl bg-accent font-semibold text-stone-950 active:bg-accent-strong"
                >
                  Dauerhaften Speicher anfordern
                </button>
              </>
            )}
          </>
        )}
      </Card>

      <Card title="Genres">
        <GenreSection />
      </Card>

      <Card title="Backup">
        {active && <BackupSection currentBooks={active.works} currentSeries={active.series} />}
      </Card>

      <Card title="Daten löschen">
        {active && <ClearDatabase books={active.works} series={active.series} />}
      </Card>

      <Card title="Beta-Version">
        {active && <ChannelSection currentBooks={active.works} currentSeries={active.series} />}
      </Card>

      <Card title="Über">
        <dl>
          <Row label="Version" value={CHANNEL === 'beta' ? `${__APP_VERSION__} (Beta)` : __APP_VERSION__} />
        </dl>
      </Card>
    </>
  );
}
