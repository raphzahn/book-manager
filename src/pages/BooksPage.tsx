import { useLiveQuery } from 'dexie-react-hooks';
import { db, isActive } from '../db/db';
import { EmptyState, PageHeader } from '../components/PageHeader';

export function BooksPage() {
  const works = useLiveQuery(() => db.works.orderBy('title').filter(isActive).toArray(), []);

  return (
    <>
      <PageHeader title="Bücher">{works ? `${works.length} Bücher in der Sammlung` : 'Lade …'}</PageHeader>
      {works?.length === 0 && <EmptyState>Noch keine Bücher. Erfassen folgt in Etappe 2.</EmptyState>}
      <ul className="divide-y divide-stone-200 dark:divide-stone-800">
        {works?.map((w) => (
          <li key={w.id} className="py-3">
            <p className="font-medium">{w.title}</p>
            <p className="text-sm text-stone-500 dark:text-stone-400">{w.authors.join(', ')}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
