import { PageHeader } from '../components/PageHeader';
import { SearchIcon } from '../components/Icons';

export function FleaMarketPage() {
  return (
    <>
      <PageHeader title="Flohmarkt">Schnell prüfen: Habe ich das schon?</PageHeader>

      <label className="relative block">
        <span className="sr-only">Titel, Autor oder ISBN suchen</span>
        <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-stone-400">
          <SearchIcon />
        </span>
        <input
          type="search"
          disabled
          placeholder="Titel, Autor oder ISBN"
          className="h-14 w-full rounded-2xl border border-stone-300 bg-white pr-4 pl-12 text-lg placeholder:text-stone-400 disabled:opacity-60 dark:border-stone-700 dark:bg-stone-900"
        />
      </label>

      <p className="mt-4 text-sm text-stone-500 dark:text-stone-400">
        Suche und Barcode-Scan folgen in Etappe 5 und 6.
      </p>
    </>
  );
}
