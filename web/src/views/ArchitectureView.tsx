import { useEffect, useRef, useState } from 'react';
import * as I from '../icons.tsx';
import { components, diagrams, system, type Diagram, type Part, type Point, type Tone } from './architectureData.ts';
import './architecture.css';
import { FieldDemo } from './FieldDemo.tsx';

const tones: Record<Tone, string> = {
  local: 'Local drill', proposed: 'Simulated or proposed', earlier: 'Earlier button design', cloud: 'Connected service',
};
const width = 1320, column = width / 5, row = 122;
const x = ([col]: Point) => (col + .5) * column;
const y = ([, line]: Point) => (line + .5) * row;

// Long runs in the overview use the clear space between rows. The leftmost
// return wire carries street updates back to the same resident phone.
const runs: Partial<Record<`${Part}-${Part}`, string>> = {
  'desk-queue': 'M924 283 V354 Q924 366 912 366 H408 Q396 366 396 378 V388',
  'phone-client': 'M158 283 V537 Q158 549 170 549 H290',
  'phone-fallback': 'M106 283 V632',
  'gateway-api': 'M502 671 H586 Q598 671 598 659 V588',
  'risk-db': 'M766 793 H912 Q924 793 924 781 V710',
  'maps-phone': 'M26 793 H20 Q10 793 10 783 V254 Q10 244 20 244 H26',
};

// End at the 212 × 78 component borders. Split the two phone paths at separate ports.
function connector(diagram: Diagram, from: Part, to: Part) {
  const a = diagram.points[from]!, b = diagram.points[to]!;
  const run = diagram === system && runs[`${from}-${to}`];
  if (run) return run;
  if (a[0] === b[0]) {
    const sign = Math.sign(y(b) - y(a));
    return `M${x(a)} ${y(a) + 39 * sign} V${y(b) - 39 * sign}`;
  }
  if (a[1] - b[1] === 1) {
    // Fan the two outside forecast inputs into the bottom of the engine.
    const port = x(b) + Math.sign(x(a) - x(b)) * 70;
    return `M${x(a)} ${y(a) - 39} V${y(b) + row / 2} H${port} V${y(b) + 39}`;
  }
  const left = x(a) + 106, right = x(b) - 106;
  if (a[0] > b[0]) return `M${x(a)-106} ${y(a)} H${x(b)+106}`;
  const start = y(a) + (a[1] % 1 ? Math.sign(y(b) - y(a)) * 17 : 0);
  const end = y(b) + (b[1] % 1 ? Math.sign(y(a) - y(b)) * 17 : 0);
  if (start === end) return `M${left} ${start} H${right}`;
  const mid = (left + right) / 2, bend = Math.sign(end - start) * 10;
  return `M${left} ${start} H${mid-10} Q${mid} ${start} ${mid} ${start+bend} V${end-bend} Q${mid} ${end} ${mid+10} ${end} H${right}`;
}

type Selection = { diagram: Diagram; part: Part };
function Flow({ diagram, selected, onPick }: {
  diagram: Diagram; selected: Part | undefined; onPick: (part: Part) => void;
}) {
  const { points, lanes, rows, name } = diagram;
  const number = diagrams.indexOf(diagram) + 1;
  const height = rows * row;
  const button = (part: Part, point: Point, positioned: boolean) => {
    const [Icon, title, detail] = components[part];
    return <button key={part} className={'arch-node arch-' + point[2]} aria-pressed={selected === part}
      style={positioned ? { left: x(point) / width * 100 + '%', top: y(point) / height * 100 + '%' } : undefined}
      onClick={() => onPick(part)}>
      <span className="arch-icon"><Icon size="1em"/></span>
      <span className="arch-copy"><strong>{title}</strong><span>{detail}</span></span>
    </button>;
  };
  return <section className={diagram === system ? 'arch-section arch-system' : 'arch-section'} aria-label={name}>
    {diagram !== system && <h2><span>0{number}</span>{name}</h2>}
    <div className="arch-graph" style={{ aspectRatio: width + ' / ' + height }}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {lanes.map(({ tone, parts, reply }, i) => {
          const arrow = 'tip-' + number + '-' + i;
          const marker = 'url(#' + arrow + ')';
          return <g key={i} className={'arch-' + tone}>
            <defs><marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path fill="currentColor" d="M0 0L10 5L0 10Z"/>
            </marker></defs>
            {parts.slice(1).map((part, j) => <path key={part} d={connector(diagram, parts[j]!, part)}
              stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeDasharray={tone === 'proposed' ? '5 4' : undefined}
              fill="none" markerStart={reply ? marker : undefined} markerEnd={marker}/>)}
          </g>;
        })}
        {diagram === system && <>
          <text className="arch-wire-label arch-proposed" x="660" y="362">SOS and ward receipts via LoRa</text>
          <text className="arch-wire-label arch-cloud" x="221" y="539">Data</text>
          <text className="arch-wire-label arch-cloud" x="714" y="676">Assess</text>
          <text className="arch-wire-label arch-cloud" x="854" y="784">Records</text>
        </>}
      </svg>
      {(Object.keys(points) as Part[]).map(part => button(part, points[part]!, true))}
    </div>
    {diagram !== system && <div className="arch-mobile">
      {lanes.map(({ tone, parts, reply }, i) =>
        <ol key={i} className={'arch-' + tone} aria-label={tones[tone]}>
          {parts.map(part => <li key={part} className={reply ? 'arch-both' : ''}>{button(part, points[part]!, false)}</li>)}
        </ol>)}
    </div>}
  </section>;
}

const tabs = [system, ...diagrams];
const anchors = tabs.map(({ name }) => '#' + name.toLowerCase().replaceAll(' ', '-'));
const linkedTrace = () => Math.max(0, anchors.indexOf(location.hash));
export default function ArchitectureView({ standalone = false, mascot = '/favicon.svg' }: { standalone?: boolean; mascot?: string }) {
  const [trace, setTrace] = useState(() => standalone ? linkedTrace() : 0);
  const [field, setField] = useState(() => standalone && location.hash === '#field-demo');
  const [selected, select] = useState<Selection>();
  const [size, setSize] = useState(100);
  const canvas = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [expanded, expand] = useState(false);
  async function toggleScreen() {
    if (expanded) {
      if (document.fullscreenElement === root.current) await document.exitFullscreen();
      expand(false);
      return;
    }
    expand(true);
    try { await root.current?.requestFullscreen?.(); } catch { /* CSS focus mode is available on mobile. */ }
  }
  useEffect(() => {
    const sync = () => expand(document.fullscreenElement === root.current);
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') expand(false); };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  const active = tabs[trace]!;
  const overview = active === system;
  const minimum = overview ? 25 : 75;
  const [Icon, title, , description] = selected ? components[selected.part] : [
    active.icon, active.name, '', active.summary,
  ] as const;
  function show(index: number) {
    setField(false);
    setTrace(index);
    if (index !== 0) setSize(value => Math.max(75, value));
    select(undefined);
    canvas.current?.scrollTo(0, 0);
  }
  useEffect(() => {
    if (!standalone) return;
    const followLink = () => location.hash === '#field-demo' ? setField(true) : show(linkedTrace());
    window.addEventListener('hashchange', followLink);
    return () => window.removeEventListener('hashchange', followLink);
  }, [standalone]);
  return <div className={expanded ? 'arch arch-expanded' : 'arch'} ref={root} dir="ltr" lang="en">
    {!standalone && <a href="#/how" className="arch-back"><I.ArrowLeftIcon/> How it works</a>}
    <div className="arch-head">
      <h1>{standalone && <span><img width="38" height="34" src={mascot} alt=""/> Vellam <b>/</b></span>}System architecture</h1>
      <div className="arch-zoom" role="group" aria-label="Diagram size">
        {!field && <><button aria-label="Zoom out" disabled={size <= minimum} onClick={() => setSize(size - 25)}><I.MinusIcon size={16}/></button>
        <button title="Reset size" aria-label={`Reset size, currently ${size}%`} onClick={() => setSize(100)}>{size}%</button>
        <button aria-label="Zoom in" disabled={size >= 200} onClick={() => setSize(size + 25)}><I.PlusIcon size={16}/></button></>}
        <button className="arch-full" onClick={toggleScreen} title={expanded ? 'Exit full screen' : 'Full screen'}
          aria-label={expanded ? 'Exit full screen' : 'Full screen'} aria-pressed={expanded}><I.ArrowsOutIcon size={17}/></button>
      </div>
    </div>
    <div className="arch-bar" role="group" aria-label="Trace a route or open the wiring designer">
      {tabs.map(({ name, icon: TabIcon }, i) => <button key={name} aria-pressed={!field && trace === i} onClick={() => {
        show(i);
        if (standalone) history.replaceState(null, '', anchors[i]);
      }}>
        <TabIcon size={16}/>{name}
      </button>)}
      <button aria-pressed={field} onClick={() => {
        setField(true);
        if (standalone) history.replaceState(null, '', '#field-demo');
      }}><I.RadioTowerIcon size={16}/>Field system</button>
      <a className="arch-wiring" href="./wiring.html" target="_blank" rel="noopener" aria-label="Offline SOS wiring designer (opens in a new tab)">
        <I.BoardIcon size={17}/> Wiring designer <I.ArrowUpRightIcon size={15}/>
      </a>
      <a className="arch-wiring arch-book" href="./Vellam-Handbook.pdf" target="_blank" rel="noopener">
        <I.BookOpenTextIcon size={17}/> Handbook PDF <I.ArrowUpRightIcon size={15}/>
      </a>
    </div>
    {field ? <FieldDemo/> : <><div className="arch-info" aria-live="polite" aria-atomic="true">
      <strong><Icon size={18}/>{title}</strong><span>{description}</span>
    </div>
    <div className="arch-canvas" tabIndex={0} ref={canvas} aria-label="System diagram. Select a component for details.">
      <div className="arch-sheet" style={{ width: size + '%', minWidth: overview ? size * 9.6 : 0, fontSize: size + '%' }}>
        <Flow diagram={active} selected={selected?.part} onPick={part => select({ diagram: active, part })}/>
      </div>
    </div>
    <div className="arch-key">
      {(Object.keys(tones) as Tone[]).filter(tone => Object.values(active.points).some(p => p[2] === tone))
        .map(tone => <span key={tone} className={'arch-' + tone}>{tones[tone]}</span>)}
    </div></>}
  </div>;
}
