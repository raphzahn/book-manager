import { Link } from 'react-router';
import type { BookSummary } from '../db/books';
import { OwnedBadge } from './ui';

/** Liste von Büchern mit Besitz-Status; jeder Eintrag führt zur Detailansicht */
export function BookList({ books, largeBadges }: { books: BookSummary[]; largeBadges?: boolean }) {
  return (
    <ul className="divide-y divide-stone-200 dark:divide-stone-800">
      {books.map((book) => (
        <li key={book.id}>
          <Link to={`/buecher/${book.id}`} className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0">
              <span className="block truncate font-medium">{book.title}</span>
              <span className="block truncate text-sm text-stone-500 dark:text-stone-400">
                {[book.authors.join(', '), book.year].filter(Boolean).join(' · ')}
              </span>
            </span>
            <OwnedBadge owned={book.owned} large={largeBadges} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
