import { lazy, Suspense, useEffect, useState } from 'react';
import { AppShell, BareShell, PublicShell, ResponderShell, useShortcuts, type ChromeProps, type Section } from './components/Shell.tsx';
import { LanguageContext, LANGUAGES, loadLanguage, type Language, type Translation } from './i18n.ts';
import ENGLISH from './locales/en.json';
import { HowView } from './views/HowView.tsx';
import { LandingView } from './views/LandingView.tsx';
import { PlaceView } from './views/PlaceView.tsx';
import { PrepareView } from './views/PrepareView.tsx';
import { ReplayView } from './views/ReplayView.tsx';
import { SafeView } from './views/SafeView.tsx';
import { SosView } from './views/SosView.tsx';
import { TeamView } from './views/TeamView.tsx';
import { VolunteerView } from './views/VolunteerView.tsx';
import { WardView } from './views/WardView.tsx';

// The map screens bring a map engine with them, so they load only when opened: the landing
// page and the SOS screen stay small on a weak connection.
const MapView = lazy(() => import('./views/MapView.tsx').then((module) => ({ default: module.MapView })));
const ArchitectureView = lazy(() => import('./views/ArchitectureView.tsx'));

/**
 * Routes live in the URL hash so a place can be shared as a link and the site needs no
 * server-side routing. Each route belongs to exactly one area, and each area has its own
 * chrome, so a resident never lands in the responder console and a rescuer's screen is
 * not cluttered with resident navigation:
 *
 *   public     #/  #/how
 *   resident   #/map  #/replay  #/replay/<date>  #/place/<lat,lon>[/<date>]  #/report/<lat,lon>
 *              #/3d/<lat,lon>[/<date>] (the map, tilted to 3D at that spot)  #/prepare  #/volunteer  #/sos
 *   responder  #/ward
 *   link       #/safe/<id>/<token>, from a check-in email
 *   team       #/team/<job>, the rescue job a ward officer shared with a team
 */
export type Route =
  | { view: 'home' }
  | { view: 'how' }
  | { view: 'architecture' }
  | { view: 'map'; date?: string; start3d?: { lat: number; lon: number } }
  | { view: 'replay' }
  | { view: 'place'; lat: number; lon: number; date?: string; focus?: 'report' }
  | { view: 'prepare' }
  | { view: 'sos' }
  | { view: 'volunteer' }
  | { view: 'ward' }
  | { view: 'safe'; id?: string; token?: string }
  | { view: 'team'; code: string };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  switch (parts[0]) {
    case 'architecture':
      return { view: 'architecture' };
    case 'map':
    case 'check':
      return { view: 'map' };
    case 'replay':
      return parts[1] === undefined ? { view: 'replay' } : { view: 'map', date: parts[1] };
    case 'prepare':
      return { view: 'prepare' };
    case 'sos':
      return { view: 'sos' };
    case 'volunteer':
      return { view: 'volunteer' };
    case 'ward':
      return { view: 'ward' };
    case 'team':
      return { view: 'team', code: parts[1] ?? '' };
    case 'safe':
      return { view: 'safe', ...(parts[1] === undefined ? {} : { id: parts[1] }), ...(parts[2] === undefined ? {} : { token: parts[2] }) };
    case 'how':
    case 'about':
      return { view: 'how' };
    case 'place':
    case 'report':
    case '3d': {
      const [lat, lon] = (parts[1] ?? '').split(',').map(Number);
      if (lat !== undefined && lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon)) {
        if (parts[0] === '3d') return { view: 'map', start3d: { lat, lon }, ...(parts[2] === undefined ? {} : { date: parts[2] }) };
        return {
          view: 'place',
          lat,
          lon,
          ...(parts[2] === undefined ? {} : { date: parts[2] }),
          ...(parts[0] === 'report' ? { focus: 'report' as const } : {}),
        };
      }
      return { view: 'map' };
    }
    default:
      return { view: 'home' };
  }
}

function sectionOf(route: Route): Section {
  switch (route.view) {
    case 'map':
      return route.date === undefined ? 'map' : 'storms';
    case 'replay':
      return 'storms';
    case 'place':
      return route.date === undefined ? 'map' : 'storms';
    case 'prepare':
      return 'prepare';
    case 'sos':
      return 'sos';
    case 'volunteer':
      return 'volunteer';
    default:
      return 'map';
  }
}

export function placeLink(lat: number, lon: number, date?: string): string {
  return `#/place/${lat.toFixed(5)},${lon.toFixed(5)}${date === undefined ? '' : `/${date}`}`;
}

export function reportLink(lat: number, lon: number): string {
  return `#/report/${lat.toFixed(5)},${lon.toFixed(5)}`;
}

type Theme = 'light' | 'dark';

function stored<T extends string>(key: string, allowed: readonly T[]): T | undefined {
  try {
    const value = localStorage.getItem(key);
    return allowed.includes(value as T) ? (value as T) : undefined;
  } catch {
    return undefined;
  }
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The choice simply does not persist where storage is unavailable.
  }
}

const ENGLISH_ONLY: Translation = { language: 'en', table: ENGLISH };

function initialTheme(): Theme {
  return stored('vellam-theme', ['light', 'dark']) ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

const TITLES: Partial<Record<Route['view'], string>> = {
  replay: 'Storm replays',
  prepare: 'Prepare',
  volunteer: 'Volunteer',
  sos: 'Emergency',
  place: 'Your street',
};

export function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [language, setLanguage] = useState<Language>(() => stored('vellam-language', LANGUAGES.map((item) => item.code)) ?? 'en');
  const [translation, setTranslation] = useState<Translation>({ language: 'en', table: ENGLISH });
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => {
      window.removeEventListener('hashchange', onChange);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    // Urdu reads right to left; every other language offered reads left to right.
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
    remember('vellam-language', language);
    let current = true;
    // On a failed fetch the page stays in the language it was already showing.
    loadLanguage(language).then(
      (table) => {
        if (current) setTranslation({ language, table });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [language]);

  const pageTheme = route.view === 'architecture' ? 'light' : theme;
  useEffect(() => {
    document.documentElement.dataset['theme'] = pageTheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', pageTheme === 'dark' ? '#0b1220' : '#2f6bff');
  }, [pageTheme]);
  useEffect(() => remember('vellam-theme', theme), [theme]);

  // The responder console and the links in emails do not take the resident shortcuts.
  useShortcuts(route.view !== 'ward' && route.view !== 'safe' && route.view !== 'team', () => {
    setShortcutsOpen(true);
  });

  const chrome: ChromeProps = {
    theme,
    onTheme: () => {
      setTheme(theme === 'dark' ? 'light' : 'dark');
    },
    language,
    onLanguage: setLanguage,
    shortcutsOpen,
    onShortcuts: setShortcutsOpen,
  };

  const content = (() => {
    switch (route.view) {
      case 'home':
        return <LandingView {...chrome} />;
      case 'architecture':
        return <PublicShell {...chrome}><Suspense fallback={<p>Loading architecture…</p>}><ArchitectureView /></Suspense></PublicShell>;
      case 'how':
        return (
          <PublicShell {...chrome}>
            <HowView />
          </PublicShell>
        );
      case 'ward':
        return (
          <ResponderShell {...chrome}>
            <WardView />
          </ResponderShell>
        );
      case 'team':
        // A rescue team's job, opened from a shared link: its own page, no resident chrome.
        return <TeamView code={route.code} />;
      case 'safe':
        return (
          <BareShell>
            <SafeView {...(route.id === undefined ? {} : { id: route.id })} {...(route.token === undefined ? {} : { token: route.token })} />
          </BareShell>
        );
      default: {
        const immersive = route.view === 'map';
        return (
          <AppShell {...chrome} section={sectionOf(route)} immersive={immersive} wide={route.view === 'place'} title={TITLES[route.view] ?? ''}>
            {route.view === 'map' && (
              <Suspense fallback={<p className="loading">Loading the map…</p>}>
                <MapView
                  key={`${route.date ?? 'live'},${route.start3d === undefined ? '' : `${String(route.start3d.lat)},${String(route.start3d.lon)}`}`}
                  {...(route.date === undefined ? {} : { date: route.date })}
                  {...(route.start3d === undefined ? {} : { start3d: route.start3d })}
                />
              </Suspense>
            )}
            {route.view === 'replay' && <ReplayView />}
            {route.view === 'prepare' && <PrepareView />}
            {route.view === 'sos' && <SosView />}
            {route.view === 'volunteer' && <VolunteerView />}
            {route.view === 'place' && (
              <PlaceView
                key={`${String(route.lat)},${String(route.lon)},${route.date ?? ''},${route.focus ?? ''}`}
                point={{ lat: route.lat, lon: route.lon }}
                {...(route.date === undefined ? {} : { date: route.date })}
                {...(route.focus === undefined ? {} : { focus: route.focus })}
              />
            )}
          </AppShell>
        );
      }
    }
  })();

  // The public pages are written in English only; the chosen language applies from the
  // first page a resident actually uses.
  return <LanguageContext.Provider value={route.view === 'home' || route.view === 'how' || route.view === 'architecture' ? ENGLISH_ONLY : translation}>{content}</LanguageContext.Provider>;
}
