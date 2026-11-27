// Kleine, wiederverwendbare UI-Bausteine
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { SearchIcon } from './Icons';

export const inputClass =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base placeholder:text-stone-400 ' +
  'focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none aria-[invalid=true]:border-missing ' +
  'dark:border-stone-700 dark:bg-stone-900';

const buttonBase =
  'inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors disabled:opacity-50';

export const buttonClass = {
  primary: `${buttonBase} bg-accent text-stone-950 hover:bg-accent-strong active:bg-accent-strong`,
  secondary: `${buttonBase} border border-stone-300 bg-white hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:hover:bg-stone-800`,
  danger: `${buttonBase} bg-missing text-white hover:bg-red-700`,
};

export function SearchField({
  value,
  onChange,
  label,
  placeholder,
  autoFocus,
  large,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  autoFocus?: boolean;
  large?: boolean;
}) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-stone-400">
        <SearchIcon />
      </span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        enterKeyHint="search"
        autoComplete="off"
        className={`${large ? 'h-14 text-lg' : 'h-12 text-base'} w-full rounded-2xl border border-stone-300 bg-white pr-4 pl-12 placeholder:text-stone-400 focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none dark:border-stone-700 dark:bg-stone-900`}
      />
    </label>
  );
}

/** Badge «vorhanden» / «nicht vorhanden» */
export function OwnedBadge({ owned, large }: { owned: boolean; large?: boolean }) {
  const size = large ? 'px-3 py-1.5 text-base' : 'px-2 py-0.5 text-xs';
  return owned ? (
    <span className={`${size} inline-flex shrink-0 items-center gap-1 rounded-full bg-green-100 font-semibold text-green-800 dark:bg-green-950 dark:text-green-300`}>
      ✓ vorhanden
    </span>
  ) : (
    <span className={`${size} inline-flex shrink-0 items-center gap-1 rounded-full bg-red-100 font-semibold text-red-800 dark:bg-red-950 dark:text-red-300`}>
      ✗ nicht vorhanden
    </span>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100">
      ← {children}
    </Link>
  );
}
