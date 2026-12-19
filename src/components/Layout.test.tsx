// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { createBook } from '../db/books';
import { renderApp, resetDb } from '../test/render';

beforeEach(resetDb);

describe('Navigation', () => {
  it('zeigt alle vier Bereiche in der Hauptnavigation', () => {
    renderApp();
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    const links = Array.from(nav.querySelectorAll('a')).map((a) => a.textContent);
    expect(links).toEqual(['Flohmarkt', 'Bücher', 'Serien', 'Einstellungen']);
  });

  it('startet auf der Flohmarkt-Seite und markiert sie als aktiv', () => {
    renderApp();
    expect(screen.getByRole('heading', { level: 1, name: 'Flohmarkt' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Flohmarkt' })).toHaveAttribute('aria-current', 'page');
  });

  it.each([
    ['Bücher', 'Bücher'],
    ['Serien', 'Serien'],
    ['Einstellungen', 'Einstellungen'],
  ])('wechselt per Klick auf «%s» zur passenden Seite', async (linkName, heading) => {
    const { user } = renderApp();
    await user.click(screen.getByRole('link', { name: linkName }));
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: linkName })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Flohmarkt' })).not.toHaveAttribute('aria-current');
  });

  it('scrollt beim Seitenwechsel nach oben, aber nicht beim Tippen in die Suche', async () => {
    await createBook({ title: 'Momo', authors: [], year: null, isbn: null, publisher: '', format: '', owned: true, notes: '' });
    const scrollTo = vi.mocked(window.scrollTo);
    const { user } = renderApp();
    scrollTo.mockClear();
    await user.click(screen.getByRole('link', { name: 'Bücher' }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockClear();
    await user.type(await screen.findByRole('searchbox'), 'abc');
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('leitet unbekannte Adressen zur Flohmarkt-Seite um', () => {
    renderApp('/gibt-es-nicht');
    expect(screen.getByRole('heading', { level: 1, name: 'Flohmarkt' })).toBeInTheDocument();
  });
});
