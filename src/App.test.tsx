// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from './App';

afterEach(() => {
  window.location.hash = '';
});

describe('App (mit HashRouter)', () => {
  it('startet ohne Hash auf der Flohmarkt-Seite', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Flohmarkt' })).toBeInTheDocument();
  });

  it('öffnet die Seite aus dem Hash der Adresse (#/serien)', () => {
    window.location.hash = '#/serien';
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Serien' })).toBeInTheDocument();
  });
});
