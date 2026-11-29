import { useEffect, useState } from 'react';
import { lookupIsbn, type LookupResult } from '../lookup/lookup';

export type IsbnLookupState = { state: 'idle' } | { state: 'loading' } | { state: 'done'; result: LookupResult };

/**
 * Schlägt eine ISBN-13 nach, sobald sie gesetzt ist (null = nichts tun).
 * Ergebnisse einer früheren ISBN werden verworfen, wenn inzwischen eine andere gesucht wird.
 */
export function useIsbnLookup(isbn13: string | null): IsbnLookupState {
  const [view, setView] = useState<IsbnLookupState>({ state: 'idle' });

  useEffect(() => {
    if (!isbn13) {
      setView({ state: 'idle' });
      return;
    }
    let current = true;
    setView({ state: 'loading' });
    void lookupIsbn(isbn13).then((result) => {
      if (current) setView({ state: 'done', result });
    });
    return () => {
      current = false;
    };
  }, [isbn13]);

  return view;
}
