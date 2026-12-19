import { useEffect, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { BetaBadge, BetaWelcome } from './ChannelSection';
import { BookIcon, SearchIcon, SeriesIcon, SettingsIcon } from './Icons';

const tabs: { to: string; label: string; icon: ReactNode }[] = [
  { to: '/', label: 'Flohmarkt', icon: <SearchIcon /> },
  { to: '/buecher', label: 'Bücher', icon: <BookIcon /> },
  { to: '/serien', label: 'Serien', icon: <SeriesIcon /> },
  { to: '/einstellungen', label: 'Einstellungen', icon: <SettingsIcon /> },
];

export function Layout() {
  const { pathname } = useLocation();

  // Jede neue Seite beginnt oben (sonst bleibt die Scroll-Position der vorherigen Liste stehen)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <main className="flex-1 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-24">
        <BetaBadge />
        <BetaWelcome />
        <Outlet />
      </main>

      <nav
        aria-label="Hauptnavigation"
        className="fixed inset-x-0 bottom-0 border-t border-stone-200 bg-stone-50/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-stone-800 dark:bg-stone-950/95"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-4">
          {tabs.map((tab) => (
            <li key={tab.to}>
              <NavLink
                to={tab.to}
                end={tab.to === '/'}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                    isActive
                      ? 'text-accent-strong dark:text-accent'
                      : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
                  }`
                }
              >
                {tab.icon}
                {tab.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
