import { useLiveQuery } from 'dexie-react-hooks';
import { db, isActive } from '../db/db';
import { EmptyState, PageHeader } from '../components/PageHeader';

export function SeriesPage() {
  const series = useLiveQuery(() => db.series.orderBy('name').filter(isActive).toArray(), []);

  return (
    <>
      <PageHeader title="Serien">{series ? `${series.length} Serien` : 'Lade …'}</PageHeader>
      {series?.length === 0 && <EmptyState>Noch keine Serien. Serienverwaltung folgt in Etappe 3.</EmptyState>}
      <ul className="divide-y divide-stone-200 dark:divide-stone-800">
        {series?.map((s) => (
          <li key={s.id} className="py-3 font-medium">
            {s.name}
          </li>
        ))}
      </ul>
    </>
  );
}
