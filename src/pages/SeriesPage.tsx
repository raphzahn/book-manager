import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { listSeries } from '../db/series';
import { EmptyState, PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { buttonClass } from '../components/ui';

export function SeriesPage() {
  const series = useLiveQuery(listSeries, []);

  return (
    <>
      <PageHeader title="Serien">{series ? `${series.length} ${series.length === 1 ? 'Serie' : 'Serien'}` : 'Lade …'}</PageHeader>

      <Link to="/serien/neu" className={`${buttonClass.primary} mb-4 w-full`}>
        + Serie anlegen
      </Link>

      {series?.length === 0 && <EmptyState>Noch keine Serien. Lege eine Serie an und ordne ihr deine Bücher zu.</EmptyState>}

      <ul className="divide-y divide-stone-200 dark:divide-stone-800">
        {series?.map((s) => (
          <li key={s.id}>
            <Link to={`/serien/${s.id}`} className="block py-3">
              <span className="block font-medium">{s.name}</span>
              {s.authors.length > 0 && (
                <span className="block text-sm text-stone-500 dark:text-stone-400">{s.authors.join(', ')}</span>
              )}
              <span className="mt-2 block">
                <ProgressBar owned={s.progress.owned} total={s.progress.total} label={`Fortschritt ${s.name}`} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
