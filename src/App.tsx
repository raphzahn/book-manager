import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { FleaMarketPage } from './pages/FleaMarketPage';
import { BooksPage } from './pages/BooksPage';
import { SeriesPage } from './pages/SeriesPage';
import { SettingsPage } from './pages/SettingsPage';
import { BookNewPage } from './pages/BookNewPage';
import { BookDetailPage } from './pages/BookDetailPage';
import { BookEditPage } from './pages/BookEditPage';
import { SeriesNewPage } from './pages/SeriesNewPage';
import { SeriesDetailPage } from './pages/SeriesDetailPage';
import { SeriesEditPage } from './pages/SeriesEditPage';

/** Alle Routen der App, ohne Router (Tests nutzen einen MemoryRouter) */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<FleaMarketPage />} />
        <Route path="buecher" element={<BooksPage />} />
        <Route path="buecher/neu" element={<BookNewPage />} />
        <Route path="buecher/:id" element={<BookDetailPage />} />
        <Route path="buecher/:id/bearbeiten" element={<BookEditPage />} />
        <Route path="serien" element={<SeriesPage />} />
        <Route path="serien/neu" element={<SeriesNewPage />} />
        <Route path="serien/:id" element={<SeriesDetailPage />} />
        <Route path="serien/:id/bearbeiten" element={<SeriesEditPage />} />
        <Route path="einstellungen" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

// HashRouter: funktioniert auf GitHub Pages ohne Server-Rewrites und offline
export function App() {
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  );
}
