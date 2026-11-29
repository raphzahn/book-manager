// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { LookupResult } from '../lookup/lookup';

// Nachschlagen nachbilden: Jede Anfrage wartet, bis der Test sie beantwortet
const pending = new Map<string, (r: LookupResult) => void>();
vi.mock('../lookup/lookup', () => ({
  lookupIsbn: vi.fn((isbn: string) => new Promise<LookupResult>((resolve) => pending.set(isbn, resolve))),
}));

const { useIsbnLookup } = await import('./useIsbnLookup');

describe('useIsbnLookup', () => {
  it('tut nichts ohne ISBN', () => {
    const { result } = renderHook(() => useIsbnLookup(null));
    expect(result.current).toEqual({ state: 'idle' });
  });

  it('lädt und liefert das Ergebnis', async () => {
    const { result } = renderHook(() => useIsbnLookup('9783492704793'));
    expect(result.current).toEqual({ state: 'loading' });
    await act(async () => pending.get('9783492704793')!({ status: 'not-found' }));
    expect(result.current).toEqual({ state: 'done', result: { status: 'not-found' } });
  });

  it('verwirft das Ergebnis einer älteren Suche', async () => {
    const { result, rerender } = renderHook(({ isbn }) => useIsbnLookup(isbn), { initialProps: { isbn: '9783453316911' as string | null } });
    rerender({ isbn: '9783608939774' });
    await act(async () => pending.get('9783453316911')!({ status: 'offline' }));
    expect(result.current).toEqual({ state: 'loading' });
    await act(async () => pending.get('9783608939774')!({ status: 'not-found' }));
    await waitFor(() => expect(result.current).toEqual({ state: 'done', result: { status: 'not-found' } }));
  });

  it('kehrt in den Ruhezustand zurück, wenn die ISBN wegfällt', () => {
    const { result, rerender } = renderHook(({ isbn }) => useIsbnLookup(isbn), { initialProps: { isbn: '9783492706643' as string | null } });
    rerender({ isbn: null });
    expect(result.current).toEqual({ state: 'idle' });
  });
});
