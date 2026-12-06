import { useEffect, useState, type ReactNode } from 'react';
import type { Level, PlaceSummary } from '../../../engine/src/core/types.ts';
import { api } from '../api.ts';
import { placeLink } from '../App.tsx';
import { Mascot, type Mood } from '../components/Mascot.tsx';
import { PublicNav, SHORTCUTS, ShortcutsSheet, SiteFooter, type ChromeProps } from '../components/Shell.tsx';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BroadcastIcon,
  ChatTextIcon,
  ClockCounterClockwiseIcon,
  CloudRainIcon,
  CubeIcon,
  DashboardIcon,
  DeviceMobileIcon,
  DropIcon,
  FirstAidKitIcon,
  HandHeartIcon,
  KeyboardShortcutIcon,
  LifebuoyIcon,
  MapTrifoldIcon,
  ScalesIcon,
  ShieldCheckIcon,
  TranslateIcon,
  TutorialIcon,
  UsersThreeIcon,
  WifiSlashIcon,
  type Icon,
} from '../icons.tsx';
import { LEVEL } from '../level.ts';

const RANK: Record<Level, number> = { LOW: 0, WATCH: 1, HIGH: 2, SEVERE: 3 };

interface Feature {
  readonly icon: Icon;
  readonly title: string;
  readonly body: string;
  readonly tone: string;
  readonly wide?: boolean;
}

const FEATURES: readonly Feature[] = [
  { icon: CloudRainIcon, tone: 'blue', wide: true, title: '48 hours, street by street', body: 'LOW, WATCH, HIGH or SEVERE in six-hour windows from rain, terrain, the 2015 flood record, reservoirs and the tide. Every level shows its evidence.' },
  { icon: MapTrifoldIcon, tone: 'cyan', title: 'A live city map', body: 'Every locality as a coloured pin, the most urgent first, with the next 48 hours played through.' },
  { icon: CubeIcon, tone: 'violet', title: 'Your street in 3D', body: 'Real ground heights and buildings, so you can see where water collects and where higher ground is.' },
  { icon: LifebuoyIcon, tone: 'red', wide: true, title: 'SOS that gets through', body: 'Facts in, priority out. By app, by SMS, or by LoRa radio when there is no phone network at all, and the rescue team’s reply comes back the same way.' },
  { icon: DropIcon, tone: 'blue', title: 'Neighbours’ reports', body: 'How deep the water is where people stand. Two reports that agree raise the level for the street.' },
  { icon: HandHeartIcon, tone: 'violet', title: 'Check-ins', body: 'A volunteer is asked to check on an elderly or sick person when their street is at risk, with a backup if nobody answers.' },
  { icon: DashboardIcon, tone: 'cyan', title: 'Responder console', body: 'Rescue requests by priority, gateway health, report clusters and which drains to clear first.' },
  { icon: ClockCounterClockwiseIcon, tone: 'green', title: 'Storm replays', body: 'Cyclone Michaung, December 2015 and three more, replayed through the same rules.' },
  { icon: TranslateIcon, tone: 'blue', title: '13 languages', body: 'Tamil, Hindi, Telugu, Bengali and nine more, with Urdu right to left.' },
];

interface Role {
  readonly icon: Icon;
  readonly title: string;
  readonly who: string;
  readonly does: readonly string[];
  readonly href: string;
  readonly cta: string;
  readonly tone: string;
  readonly mood: Mood;
}

const ROLES: readonly Role[] = [
  { icon: MapTrifoldIcon, tone: 'blue', mood: 'happy', title: 'Resident', who: 'Before and during the rain', does: ['See your street’s next 48 hours', 'Move your car before the water', 'Report water depth'], href: '#/map', cta: 'Open the live map' },
  { icon: LifebuoyIcon, tone: 'red', mood: 'alert', title: 'In danger now', who: 'Water inside, people at risk', does: ['Call 112 in one tap', 'Send an SOS with who is with you', 'Works offline, by SMS or LoRa'], href: '#/sos', cta: 'Send an SOS' },
  { icon: HandHeartIcon, tone: 'violet', mood: 'mail', title: 'Volunteer', who: 'Family and neighbours', does: ['Watch over a vulnerable person', 'Carry a LoRa radio', 'Send an SOS for others'], href: '#/volunteer', cta: 'Start volunteering' },
  { icon: ShieldCheckIcon, tone: 'navy', mood: 'look_right', title: 'Responder', who: 'Ward staff and rescue teams', does: ['Rescue queue by priority', 'Dispatch with a note to the sender', 'Mesh gateway health'], href: '#/ward', cta: 'Open the console' },
];

interface Tutorial {
  readonly id: string;
  readonly label: string;
  readonly mood: Mood;
  readonly title: string;
  readonly steps: readonly { title: string; body: string }[];
  readonly href: string;
  readonly cta: string;
}

const TUTORIALS: readonly Tutorial[] = [
  {
    id: 'check',
    label: 'Check my street',
    mood: 'look_left',
    title: 'Know your street’s next 48 hours in under a minute',
    steps: [
      { title: 'Open the live map', body: 'Press M, or “Open live map”. The places most at risk are listed first along the bottom.' },
      { title: 'Find your street', body: 'Tap the location button to use where you are, or press / to search any street in India.' },
      { title: 'Read the card, then the reasons', body: 'The level for each six-hour window, what to do now, and every fact behind it. “3D street” shows where water collects.' },
    ],
    href: '#/map',
    cta: 'Try it on the map',
  },
  {
    id: 'sos',
    label: 'Send an SOS',
    mood: 'alert',
    title: 'Ask for rescue, even with no data connection',
    steps: [
      { title: 'Press S, or the red SOS button', body: 'It is in the dock on every screen. Call 112 first if you can make a call.' },
      { title: 'Tell us facts, not a priority', body: 'Water depth, who is with you, rising water, medical needs. Vellam works out the priority the same way for everyone.' },
      { title: 'It finds a way out', body: 'Sent at once if any network works; otherwise saved and sent later, with SMS and LoRa radio as fallbacks. A rescuer’s note comes back to you.' },
    ],
    href: '#/sos',
    cta: 'See the SOS screen',
  },
  {
    id: 'volunteer',
    label: 'Volunteer',
    mood: 'mail',
    title: 'Watch over someone who cannot watch the forecast',
    steps: [
      { title: 'Pick their street', body: 'Use your location at their home, or open their street on the map.' },
      { title: 'Give your email and a backup', body: 'Nothing about the person is stored, only the street and your contacts.' },
      { title: 'Answer when it rains', body: 'At HIGH risk you are asked to confirm they are safe. No answer in two hours, and your backup is told.' },
    ],
    href: '#/volunteer',
    cta: 'Set up a check-in',
  },
  {
    id: 'respond',
    label: 'Respond',
    mood: 'look_right',
    title: 'Run the rescue queue for your ward',
    steps: [
      { title: 'Open the console with your ward key', body: 'A separate screen for staff: nothing a resident can tap by mistake.' },
      { title: 'Work the queue top down', body: 'P1 first, then the longest waiting. Each request shows depth, people, why it is P1, battery and radio signal.' },
      { title: 'Dispatch with a note', body: '“Team on the way, boat 2, 15 min” reaches the sender in the app, or on their radio over LoRa.' },
    ],
    href: '#/ward',
    cta: 'Open the console',
  },
];

const LADDER: readonly { icon: Icon; title: string; body: string }[] = [
  { icon: DeviceMobileIcon, title: 'Data works', body: 'Sent straight to the rescue queue.' },
  { icon: WifiSlashIcon, title: 'Data drops', body: 'Saved on the phone, sent the moment any network returns.' },
  { icon: ChatTextIcon, title: 'Only SMS', body: 'The whole request fits one text message.' },
  { icon: BroadcastIcon, title: 'No network at all', body: 'LoRa radios relay it kilometres to a rooftop gateway.' },
];

function FloatChip({ className, children }: { className: string; children: ReactNode }) {
  return <div className={`hero-chip ${className}`}>{children}</div>;
}

/** The public front page: what Vellam is, who it is for, and how to use it. */
export function LandingView({ shortcutsOpen, onShortcuts }: ChromeProps) {
  const [top, setTop] = useState<PlaceSummary>();
  const [tutorial, setTutorial] = useState(TUTORIALS[0]?.id ?? 'check');

  useEffect(() => {
    api.city().then(
      (snapshot) => setTop([...snapshot.places].filter((place) => place.kind === 'LOCALITY').sort((a, b) => RANK[b.level] - RANK[a.level] || b.worst24hMm - a.worst24hMm)[0]),
      () => undefined,
    );
  }, []);

  const active = TUTORIALS.find((item) => item.id === tutorial) ?? TUTORIALS[0];

  return (
    <div className="landing">
      <section className="hero">
        <PublicNav variant="hero" />
        <div className="hero-copy">
          <a className="hero-badge" href="#/sos">
            <span>New</span> SOS over LoRa radio when phones lose signal <ArrowRightIcon weight="bold" />
          </a>
          <h1>
            Know before the water does.
            <br />
            Get help when it comes.
          </h1>
          <p>Street-level flood outlooks for the next 48 hours, and a rescue line that keeps working when the network does not.</p>
          <div className="hero-actions">
            <a className="button button-hero-outline button-large" href="#/sos">
              <LifebuoyIcon weight="bold" /> I need help now
            </a>
            <a className="button button-hero-solid button-large" href="#/map">
              Check my street <ArrowRightIcon weight="bold" />
            </a>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-rain" />
          <div className="hero-mascot">
            <Mascot mood="happy" size={560} interactive />
          </div>
          <FloatChip className="chip-a">
            {top === undefined ? (
              <>
                <i style={{ background: LEVEL.SEVERE.colour }} /> Velachery · SEVERE in 18 h
              </>
            ) : (
              <>
                <i style={{ background: LEVEL[top.level].colour }} /> Live · {top.name} · {top.level} · {top.worst24hMm} mm
              </>
            )}
          </FloatChip>
          <FloatChip className="chip-b">
            <LifebuoyIcon weight="bold" /> SOS received · P1 · team on the way
          </FloatChip>
          <FloatChip className="chip-c">
            <BroadcastIcon weight="bold" /> LoRa gateway online · 14 nodes
          </FloatChip>
        </div>
      </section>

      <section className="stat-strip" aria-label="Vellam in numbers">
        <div>
          <strong>48 h</strong>
          <span>ahead, in six-hour windows</span>
        </div>
        <div>
          <strong>51</strong>
          <span>forecast runs behind every chance</span>
        </div>
        <div>
          <strong>4</strong>
          <span>ways an SOS gets out</span>
        </div>
        <div>
          <strong>13</strong>
          <span>Indian languages</span>
        </div>
      </section>

      <section className="landing-section" id="features">
        <div className="section-head">
          <span className="eyebrow">
            <CloudRainIcon weight="bold" /> Features
          </span>
          <h2>Before the rain, during the flood, and after</h2>
          <p>One app for the whole storm: what is coming to your street, what to do about it, and how to get help.</p>
        </div>
        <div className="feature-grid">
          {FEATURES.map((feature) => {
            const FeatureIcon = feature.icon;
            return (
              <article key={feature.title} className={['feature', `tone-${feature.tone}`, feature.wide === true ? 'feature-wide' : ''].join(' ').trim()}>
                <span className="feature-icon">
                  <FeatureIcon weight="bold" size={24} />
                </span>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="landing-section landing-tint" id="roles">
        <div className="section-head">
          <span className="eyebrow">
            <UsersThreeIcon weight="bold" /> Who it is for
          </span>
          <h2>Start where you are</h2>
          <p>Each role has its own space, with only the tasks that are theirs.</p>
        </div>
        <div className="role-cards">
          {ROLES.map((role) => {
            const RoleIcon = role.icon;
            return (
              <a key={role.title} className={`role-card tone-${role.tone}`} href={role.href}>
                <span className="role-card-art">
                  <Mascot mood={role.mood} size={88} />
                </span>
                <span className="role-card-title">
                  <RoleIcon weight="bold" /> {role.title}
                </span>
                <span className="muted">{role.who}</span>
                <ul>
                  {role.does.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <span className="role-card-cta">
                  {role.cta} <ArrowUpRightIcon weight="bold" />
                </span>
              </a>
            );
          })}
        </div>
      </section>

      <section className="landing-section" id="tutorials">
        <div className="section-head">
          <span className="eyebrow">
            <TutorialIcon weight="bold" /> Tutorials
          </span>
          <h2>Learn it before you need it</h2>
          <p>Three steps for each task. Try them on a dry day.</p>
        </div>
        <div className="tutorial">
          <div className="tutorial-tabs" role="tablist" aria-label="Tutorials">
            {TUTORIALS.map((item) => (
              <button key={item.id} type="button" role="tab" aria-selected={item.id === tutorial} className={item.id === tutorial ? 'active' : ''} onClick={() => setTutorial(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          {active !== undefined && (
            <div className="tutorial-panel" role="tabpanel">
              <div className="tutorial-art">
                <Mascot mood={active.mood} size={220} interactive />
              </div>
              <div className="tutorial-copy">
                <h3>{active.title}</h3>
                <ol className="steps">
                  {active.steps.map((step, index) => (
                    <li key={step.title}>
                      <span className="step-badge">{index + 1}</span>
                      <div>
                        <strong>{step.title}</strong>
                        <p>{step.body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <a className="button button-solid" href={active.href}>
                  {active.cta} <ArrowRightIcon weight="bold" />
                </a>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="landing-section landing-dark" id="offline">
        <div className="section-head">
          <span className="eyebrow eyebrow-light">
            <WifiSlashIcon weight="bold" /> No network?
          </span>
          <h2>An SOS that finds its own way out</h2>
          <p>Floods take towers and power with them. Vellam steps down a ladder until something gets through, and the same request is never counted twice.</p>
        </div>
        <ol className="ladder">
          {LADDER.map((step, index) => {
            const StepIcon = step.icon;
            return (
              <li key={step.title}>
                <span className="ladder-icon">
                  <StepIcon weight="bold" size={24} />
                </span>
                <span className="ladder-index">0{index + 1}</span>
                <strong>{step.title}</strong>
                <p>{step.body}</p>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="landing-section" id="quick">
        <div className="quick-strip">
          <div>
            <span className="eyebrow">
              <KeyboardShortcutIcon weight="bold" /> Quick access
            </span>
            <h2>Every urgent action, one key or one tap away</h2>
            <p>The red SOS button sits in the dock on every screen; the + button holds report water, check my spot and call 112.</p>
            <button type="button" className="button button-outline" onClick={() => onShortcuts(true)}>
              <KeyboardShortcutIcon weight="bold" /> All shortcuts
            </button>
          </div>
          <ul className="key-grid">
            {SHORTCUTS.slice(0, 6).map((shortcut) => (
              <li key={shortcut.keys}>
                <kbd>{shortcut.keys}</kbd>
                <span>{shortcut.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="landing-section">
        <div className="honest">
          <ScalesIcon weight="bold" size={28} />
          <div>
            <h3>What Vellam is, honestly</h3>
            <p>
              Its levels are explainable rules of thumb, not a flood simulation, and it supplements official warnings and 112 rather than replacing them. Every assessment shows the facts behind it.{' '}
              <a href="#/how">How it works</a>.
            </p>
          </div>
        </div>
      </section>

      <section className="cta-band">
        <Mascot mood="wink" size={120} />
        <div>
          <h2>Check your street before the next rain</h2>
          <p>It takes a minute, and it works offline once opened.</p>
        </div>
        <div className="hero-actions">
          <a className="button button-hero-solid button-large" href={top === undefined ? '#/map' : placeLink(top.point.lat, top.point.lon)}>
            Open the live map <ArrowRightIcon weight="bold" />
          </a>
          <a className="button button-hero-outline button-large" href="#/prepare">
            <FirstAidKitIcon weight="bold" /> Prepare
          </a>
        </div>
      </section>

      <SiteFooter />
      {shortcutsOpen && <ShortcutsSheet onClose={() => onShortcuts(false)} />}
    </div>
  );
}
