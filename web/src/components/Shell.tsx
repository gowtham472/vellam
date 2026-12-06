import { useEffect, useRef, useState, type ReactNode } from 'react';
import { placeLink, reportLink } from '../App.tsx';
import {
  ArrowLeftIcon,
  ClockCounterClockwiseIcon,
  CloseIcon,
  DropIcon,
  FirstAidKitIcon,
  HandHeartIcon,
  KeyboardShortcutIcon,
  LifebuoyIcon,
  MapPinIcon,
  MapTrifoldIcon,
  MenuIcon,
  MoonIcon,
  PhoneCallIcon,
  PlusIcon,
  ShieldCheckIcon,
  SunIcon,
  type Icon,
} from '../icons.tsx';
import { useText, type Language, type TextKey } from '../i18n.ts';
import { LanguageMenu } from './LanguageMenu.tsx';
import { Mascot } from './Mascot.tsx';

export type Section = 'map' | 'prepare' | 'storms' | 'sos' | 'volunteer';

export interface ChromeProps {
  readonly theme: 'light' | 'dark';
  readonly onTheme: () => void;
  readonly language: Language;
  readonly onLanguage: (language: Language) => void;
  readonly shortcutsOpen: boolean;
  readonly onShortcuts: (open: boolean) => void;
}

/** Finds the phone, then acts on the place. Errors go to `onError` as words a person can act on. */
export function locateThen(onPlace: (lat: number, lon: number) => void, onError: (message: string) => void): void {
  if (!('geolocation' in navigator)) {
    onError('This browser cannot share a location. Search for the street on the map instead.');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (position) => {
      onPlace(position.coords.latitude, position.coords.longitude);
    },
    () => {
      onError('Location is blocked. Allow it in the browser, or search for the street on the map.');
    },
    { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
  );
}

/** Raised on the window for the map to open its search, from the `/` shortcut. */
export const SEARCH_EVENT = 'vellam:search';

function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

export const SHORTCUTS: readonly { keys: string; label: string }[] = [
  { keys: 'S', label: 'Emergency: send an SOS' },
  { keys: 'M', label: 'Live flood map' },
  { keys: 'R', label: 'Report water where you are' },
  { keys: 'P', label: 'Prepare: what to do at each level' },
  { keys: 'V', label: 'Volunteer: watch over someone' },
  { keys: '/', label: 'Search for a street or area' },
  { keys: '?', label: 'Show these shortcuts' },
  { keys: 'Esc', label: 'Close a panel' },
];

/**
 * Single-key shortcuts, as in mail and chat apps: in an emergency the fewer steps the
 * better. They never fire while typing or with a modifier held, so they cannot clash with
 * the browser's own shortcuts.
 */
export function useShortcuts(enabled: boolean, onHelp: () => void): void {
  const help = useRef(onHelp);
  help.current = onHelp;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
      const key = event.key.toLowerCase();
      const go = (hash: string) => {
        event.preventDefault();
        location.hash = hash;
      };
      if (key === 's') go('#/sos');
      else if (key === 'm') go('#/map');
      else if (key === 'p') go('#/prepare');
      else if (key === 'v') go('#/volunteer');
      else if (key === 'r') {
        event.preventDefault();
        locateThen(
          (lat, lon) => {
            location.hash = reportLink(lat, lon);
          },
          () => {
            location.hash = '#/map';
          },
        );
      } else if (key === '/') {
        event.preventDefault();
        if (!location.hash.startsWith('#/map')) location.hash = '#/map';
        window.setTimeout(() => window.dispatchEvent(new Event(SEARCH_EVENT)), 60);
      } else if (event.key === '?') {
        event.preventDefault();
        help.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [enabled]);
}

/** Closes on Escape and on a click on the backdrop. */
function Sheet({ title, onClose, children, className }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    panel.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div
        ref={panel}
        className={['sheet', className ?? ''].join(' ').trim()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="round-button" onClick={onClose} aria-label="Close">
            <CloseIcon weight="bold" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ShortcutsSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Keyboard shortcuts" onClose={onClose}>
      <ul className="shortcut-list">
        {SHORTCUTS.map((shortcut) => (
          <li key={shortcut.keys}>
            <kbd>{shortcut.keys}</kbd>
            <span>{shortcut.label}</span>
          </li>
        ))}
      </ul>
      <p className="muted">Single keys, so they work with one hand. They are off while you type.</p>
    </Sheet>
  );
}

interface QuickAction {
  readonly label: string;
  readonly detail: string;
  readonly icon: Icon;
  readonly tone: 'blue' | 'red' | 'violet' | 'cyan' | 'green';
  readonly run: () => void;
}

/**
 * The + button: the things a resident does in a hurry, each one tap away and each tied to
 * where they are standing.
 */
function QuickSheet({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const here = (label: string, to: (lat: number, lon: number) => string) => () => {
    setBusy(label);
    setError(undefined);
    locateThen(
      (lat, lon) => {
        location.hash = to(lat, lon);
        onClose();
      },
      (message) => {
        setBusy(undefined);
        setError(message);
      },
    );
  };
  const actions: readonly QuickAction[] = [
    { label: 'Send an SOS', detail: 'For people in danger now. Works by app, SMS or LoRa radio.', icon: LifebuoyIcon, tone: 'red', run: () => ((location.hash = '#/sos'), onClose()) },
    { label: 'Report water here', detail: 'Tell neighbours how deep it is where you stand.', icon: DropIcon, tone: 'blue', run: here('Report water here', reportLink) },
    { label: 'Check my spot', detail: 'The next 48 hours where you are, and why.', icon: MapPinIcon, tone: 'cyan', run: here('Check my spot', (lat, lon) => placeLink(lat, lon)) },
    { label: 'Watch over someone', detail: 'Be asked to check on an elderly or sick person.', icon: HandHeartIcon, tone: 'violet', run: () => ((location.hash = '#/volunteer'), onClose()) },
    { label: 'Call 112', detail: 'The national emergency number.', icon: PhoneCallIcon, tone: 'green', run: () => ((window.location.href = 'tel:112'), onClose()) },
  ];
  return (
    <Sheet title="Quick actions" onClose={onClose} className="quick-sheet">
      <div className="quick-grid">
        {actions.map((action) => {
          const ActionIcon = action.icon;
          return (
            <button key={action.label} type="button" className={`quick-action tone-${action.tone}`} onClick={action.run} disabled={busy !== undefined}>
              <span className="quick-icon">
                <ActionIcon weight="bold" size={22} />
              </span>
              <span className="quick-copy">
                <strong>{busy === action.label ? 'Finding you…' : action.label}</strong>
                <span>{action.detail}</span>
              </span>
            </button>
          );
        })}
      </div>
      {error !== undefined && <p className="notice notice-warn">{error}</p>}
    </Sheet>
  );
}

const DOCK: readonly { section: Section; href: string; label: TextKey; icon: Icon }[] = [
  { section: 'map', href: '#/map', label: 'navMap', icon: MapTrifoldIcon },
  { section: 'prepare', href: '#/prepare', label: 'navPrepare', icon: FirstAidKitIcon },
  { section: 'storms', href: '#/replay', label: 'navStorms', icon: ClockCounterClockwiseIcon },
  { section: 'sos', href: '#/sos', label: 'navSos', icon: LifebuoyIcon },
];

/** The resident's navigation, under the thumb on a phone and floating on a desk. */
function Dock({ section, onQuick }: { section: Section; onQuick: () => void }) {
  const { t } = useText();
  const item = (index: number) => {
    const entry = DOCK[index];
    if (entry === undefined) return null;
    const { section: target, href, label, icon: DockIcon } = entry;
    const active = section === target;
    return (
      <a key={target} href={href} className={['dock-item', active ? 'active' : '', target === 'sos' ? 'dock-sos' : ''].join(' ').trim()} aria-current={active ? 'page' : undefined}>
        <DockIcon weight={active ? 'fill' : 'regular'} size={22} />
        <span>{t(label)}</span>
      </a>
    );
  };
  return (
    <nav className="dock" aria-label="App">
      {item(0)}
      {item(1)}
      <button type="button" className="dock-fab" onClick={onQuick} aria-label="Quick actions" title="Quick actions">
        <PlusIcon weight="bold" size={26} />
      </button>
      {item(2)}
      {item(3)}
    </nav>
  );
}

function Brand({ inverted = false }: { inverted?: boolean }) {
  return (
    <a className={['brand', inverted ? 'brand-inverted' : ''].join(' ').trim()} href="#/" aria-label="Vellam, home">
      <Mascot mood="happy" size={36} />
      <strong>Vellam</strong>
    </a>
  );
}

function ThemeButton({ theme, onTheme }: Pick<ChromeProps, 'theme' | 'onTheme'>) {
  const { t } = useText();
  const ThemeIcon = theme === 'dark' ? SunIcon : MoonIcon;
  return (
    <button type="button" className="round-button" onClick={onTheme} aria-label={t(theme === 'dark' ? 'themeLight' : 'themeDark')}>
      <ThemeIcon weight="bold" />
    </button>
  );
}

interface AppShellProps extends ChromeProps {
  readonly section: Section;
  /** Full-screen pages, the map and the 3D view, draw their own floating controls. */
  readonly immersive: boolean;
  readonly title: string;
  /** Pages laid out across the whole window, such as a place's full outlook. */
  readonly wide?: boolean;
  readonly children: ReactNode;
}

/** The resident app: a page, the dock, the + sheet and the shortcut sheet. */
export function AppShell({ section, immersive, title, wide = false, children, ...chrome }: AppShellProps) {
  const [quick, setQuick] = useState(false);
  return (
    <div className={['app-shell', immersive ? 'app-immersive' : '', section === 'sos' ? 'app-emergency' : ''].join(' ').trim()}>
      {!immersive && (
        <header className="app-bar">
          <a className="round-button" href="#/map" aria-label="Back to the map">
            <ArrowLeftIcon weight="bold" />
          </a>
          <div className="app-bar-title">
            <Mascot mood={section === 'sos' ? 'alert' : 'happy'} tone={section === 'sos' ? 'red' : 'blue'} size={30} />
            <strong>{title}</strong>
          </div>
          <div className="app-bar-actions">
            <button type="button" className="round-button hide-touch" onClick={() => chrome.onShortcuts(true)} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">
              <KeyboardShortcutIcon weight="bold" />
            </button>
            <ThemeButton theme={chrome.theme} onTheme={chrome.onTheme} />
            <LanguageMenu language={chrome.language} onLanguage={chrome.onLanguage} />
          </div>
        </header>
      )}
      <main className={immersive ? 'app-main app-main-full' : wide ? 'app-main page page-full' : 'app-main page'}>{children}</main>
      {/* The emergency screen keeps nothing that could pull someone away from asking for help. */}
      {section !== 'sos' && <Dock section={section} onQuick={() => setQuick(true)} />}
      {quick && <QuickSheet onClose={() => setQuick(false)} />}
      {chrome.shortcutsOpen && <ShortcutsSheet onClose={() => chrome.onShortcuts(false)} />}
    </div>
  );
}

const PUBLIC_LINKS: readonly { label: string; target: string }[] = [
  { label: 'Features', target: 'features' },
  { label: 'Who it is for', target: 'roles' },
  { label: 'Tutorials', target: 'tutorials' },
  { label: 'No network?', target: 'offline' },
];

/** Section links on the landing page scroll; from another page they go home first. */
function goToSection(target: string): void {
  const scroll = () => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (location.hash === '' || location.hash === '#/' || location.hash === '#') scroll();
  else {
    location.hash = '#/';
    window.setTimeout(scroll, 120);
  }
}

/** The public navigation: transparent over the blue hero, a solid blue bar elsewhere. */
export function PublicNav({ variant = 'solid' }: { variant?: 'hero' | 'solid' }) {
  const [open, setOpen] = useState(false);
  return (
    <header className={`public-nav public-nav-${variant}`}>
      <div className="public-nav-inner">
        <Brand inverted />
        <nav className="public-links" aria-label="Site">
          {PUBLIC_LINKS.map((link) => (
            <button key={link.target} type="button" onClick={() => goToSection(link.target)}>
              {link.label}
            </button>
          ))}
          <a href="#/how">How it works</a>
        </nav>
        <div className="public-actions">
          <a className="button button-hero-outline" href="#/sos">
            <LifebuoyIcon weight="bold" /> SOS
          </a>
          <a className="button button-hero-solid" href="#/map">
            Open live map
          </a>
          <button type="button" className="round-button round-on-blue public-menu" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>
            {open ? <CloseIcon weight="bold" /> : <MenuIcon weight="bold" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="public-drawer">
          {PUBLIC_LINKS.map((link) => (
            <button
              key={link.target}
              type="button"
              onClick={() => {
                setOpen(false);
                goToSection(link.target);
              }}
            >
              {link.label}
            </button>
          ))}
          <a href="#/how">How it works</a>
          <a href="#/ward">For responders</a>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <Mascot mood="calm" size={56} />
          <div>
            <strong>Vellam</strong>
            <p>Flood preparedness and rescue for India. Tamil for flood.</p>
          </div>
        </div>
        <div className="site-footer-cols">
          <div>
            <h3>Residents</h3>
            <a href="#/map">Live map</a>
            <a href="#/prepare">Prepare</a>
            <a href="#/replay">Storm replays</a>
            <a href="#/sos">Emergency SOS</a>
          </div>
          <div>
            <h3>Community</h3>
            <a href="#/volunteer">Volunteer</a>
            <a href="#/ward">Responder console</a>
            <a href="#/how">How it works</a>
          </div>
          <div>
            <h3>Emergency</h3>
            <a href="tel:112">112 · Emergency</a>
            <a href="tel:1070">1070 · State control room</a>
            <a href="tel:1913">1913 · Greater Chennai Corporation</a>
          </div>
        </div>
        <p className="site-footer-credits">
          Rain and terrain: <a href="https://open-meteo.com">Open-Meteo</a>. Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors,
          tiles © <a href="https://carto.com/attributions">CARTO</a>. 2015 flooded streets: <a href="https://github.com/osm-in/flood-map">osm-in/flood-map</a>. Icons:{' '}
          <a href="https://hugeicons.com">Hugeicons</a>. Built by team DoodleByte: Gowtham K, Jaya Suriya T R and Pranav A S. Code on{' '}
          <a href="https://github.com/gowtham472/vellam">GitHub</a>.
        </p>
      </div>
    </footer>
  );
}

/** The how-it-works page: public navigation, page, footer. */
export function PublicShell({ children, shortcutsOpen, onShortcuts }: ChromeProps & { children: ReactNode }) {
  return (
    <div className="public-shell">
      <PublicNav />
      <main className="page">{children}</main>
      <SiteFooter />
      {shortcutsOpen && <ShortcutsSheet onClose={() => onShortcuts(false)} />}
    </div>
  );
}

/** The responder console has its own frame: no resident navigation, nothing to tap by mistake. */
export function ResponderShell({ children, theme, onTheme }: ChromeProps & { children: ReactNode }) {
  return (
    <div className="responder-shell">
      <header className="responder-bar">
        <a className="brand brand-inverted" href="#/ward" aria-label="Vellam responder console">
          <Mascot mood="alert" size={34} />
          <strong>
            Vellam <span>Responder</span>
          </strong>
        </a>
        <div className="responder-bar-actions">
          <span className="responder-badge">
            <ShieldCheckIcon weight="bold" /> Ward staff only
          </span>
          <ThemeButton theme={theme} onTheme={onTheme} />
          <a className="round-button" href="#/" aria-label="Leave the console">
            <CloseIcon weight="bold" />
          </a>
        </div>
      </header>
      <main className="page page-wide responder-main">{children}</main>
    </div>
  );
}

/** For links opened from an email: just the task, and a way into the app. */
export function BareShell({ children }: { children: ReactNode }) {
  return (
    <div className="bare-shell">
      <header className="bare-bar">
        <Brand />
      </header>
      <main className="page">{children}</main>
    </div>
  );
}
