import { useEffect, useId, useRef } from 'react';

/**
 * The cloud mascot, drawn as vector art: the same body, glass highlight and faces as the
 * DoodleByte mascot (rec-hack/apps/web/components/Mascot.tsx), so it stays sharp at any
 * size and every face is a real expression, not a blurred picture. It is decoration
 * beside text that says the same thing, so it is hidden from screen readers.
 */
export type Face = 'default' | 'happy' | 'glance' | 'looking-up' | 'shy' | 'resting' | 'surprised' | 'mail' | 'code' | 'dizzy' | 'overwhelmed';

/** The moods the pages ask for, each mapped to a face. */
export type Mood = 'happy' | 'calm' | 'watch' | 'alert' | 'dizzy' | 'wink' | 'sleepy' | 'look_left' | 'look_right' | 'mail' | 'default' | 'shy' | 'overwhelmed' | 'code';

const FACE: Record<Mood, Face> = {
  default: 'default',
  happy: 'happy',
  wink: 'happy',
  calm: 'resting',
  sleepy: 'resting',
  watch: 'glance',
  look_right: 'glance',
  look_left: 'looking-up',
  alert: 'surprised',
  dizzy: 'dizzy',
  overwhelmed: 'overwhelmed',
  mail: 'mail',
  shy: 'shy',
  code: 'code',
};

const BODY =
  'M67.6995 467.244C-59.8992 374.605 -0.468872 136.895 190.057 136.895C387.788 -145.817 623.386 96.4017 608.212 100.146C861.319 72.5067 911.875 343.187 758.137 425.296C875.249 650.771 550.132 876.248 368.346 629.797C148.106 788.853 10.0174 584.352 67.6995 467.244Z';
const GLASS =
  'M397.973 125.271L118 278.312C229.79 387.84 134.236 523.469 249.851 578.449C387.017 643.679 408.306 408.578 601 411.237C528.332 306.419 497.229 241.526 458.671 147.024C448.926 123.139 420.609 112.898 397.973 125.271Z';
const BURST = 'M420 150 L470 250 L580 215 L530 315 L640 370 L528 400 L560 510 L455 455 L400 560 L370 448 L255 480 L315 380 L215 320 L330 300 L300 190 L395 250 Z';

/** Width to height of the drawing. */
const ASPECT = 797 / 905;

function spiral(cx: number, cy: number, r: number, turns = 2.4): string {
  const points: string[] = [];
  const steps = 64;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const angle = t * turns * Math.PI * 2;
    const radius = 4 + t * r;
    points.push(`${(cx + Math.cos(angle) * radius).toFixed(1)} ${(cy + Math.sin(angle) * radius).toFixed(1)}`);
  }
  return `M${points.join(' L')}`;
}

/**
 * Body colours, matched to the text beside the mascot: blue for the app, red for
 * emergencies, violet for volunteers, ink for responders, white on a coloured background.
 * The glass highlight is white on every body but blue, so it never tints the body grey.
 */
export type Tone = 'blue' | 'red' | 'violet' | 'ink' | 'white';

const TONES: Record<Tone, { body: readonly [string, string, string]; glass: string; glassMid: string; eye: string }> = {
  blue: { body: ['#0B5BBA', '#2581EE', '#00ACFF'], glass: '#88ECFC', glassMid: '#00DCFF', eye: '#fff' },
  red: { body: ['#9A0C22', '#E0243F', '#FF6B82'], glass: '#FFFFFF', glassMid: '#FFFFFF', eye: '#fff' },
  violet: { body: ['#3F25C4', '#7A5CFF', '#A895FF'], glass: '#FFFFFF', glassMid: '#FFFFFF', eye: '#fff' },
  ink: { body: ['#05070D', '#1C2333', '#3B465E'], glass: '#FFFFFF', glassMid: '#FFFFFF', eye: '#fff' },
  white: { body: ['#DCE6F7', '#F4F7FD', '#FFFFFF'], glass: '#FFFFFF', glassMid: '#FFFFFF', eye: '#14305E' },
};

function Eye({ x1, y1, x2, y2, w = 46, c }: { x1: number; y1: number; x2: number; y2: number; w?: number; c: string }) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={w} strokeLinecap="round" />;
}

/** The face; `eyeColour` is white on a coloured body and dark on a white one. */
function FaceArt({ face, eyeColour }: { face: Face; eyeColour: string }) {
  switch (face) {
    case 'happy':
      return (
        <g className="mascot-blink">
          <Eye x1={300} y1={205} x2={262} y2={350} c={eyeColour} />
          <Eye x1={410} y1={205} x2={372} y2={350} c={eyeColour} />
        </g>
      );
    case 'glance':
      return (
        <g className="mascot-look">
          <g className="mascot-blink">
            <Eye x1={455} y1={205} x2={490} y2={325} w={36} c={eyeColour} />
            <Eye x1={530} y1={205} x2={565} y2={325} w={36} c={eyeColour} />
          </g>
        </g>
      );
    case 'looking-up':
      return (
        <g className="mascot-lookup">
          <g className="mascot-blink">
            <Eye x1={395} y1={180} x2={395} y2={270} w={36} c={eyeColour} />
            <Eye x1={470} y1={180} x2={470} y2={270} w={36} c={eyeColour} />
          </g>
        </g>
      );
    case 'shy':
      return (
        <g className="mascot-blink">
          <Eye x1={245} y1={465} x2={245} y2={515} w={30} c={eyeColour} />
          <Eye x1={305} y1={465} x2={305} y2={515} w={30} c={eyeColour} />
        </g>
      );
    case 'resting':
      return (
        <g className="mascot-blink">
          <circle cx={300} cy={430} r={22} fill={eyeColour} />
          <circle cx={372} cy={430} r={22} fill={eyeColour} />
        </g>
      );
    case 'surprised':
      return (
        <g className="mascot-blink">
          <Eye x1={345} y1={285} x2={345} y2={410} w={40} c={eyeColour} />
          <Eye x1={420} y1={285} x2={420} y2={410} w={40} c={eyeColour} />
        </g>
      );
    case 'mail':
      return (
        <>
          <g className="mascot-blink">
            <Eye x1={340} y1={235} x2={340} y2={325} w={34} c={eyeColour} />
            <Eye x1={415} y1={235} x2={415} y2={325} w={34} c={eyeColour} />
          </g>
          <g className="mascot-wobble">
            <rect x={215} y={385} width={320} height={185} rx={22} fill="#A9DEFF" />
            <path d="M225 400 L375 500 L525 400" fill="none" stroke="#1363DF" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </>
      );
    case 'code':
      return (
        <g className="mascot-type" fill="none" stroke={eyeColour} strokeWidth={34} strokeLinecap="round" strokeLinejoin="round">
          <path d="M330 265 L268 330 L330 395" />
          <path d="M452 248 L392 412" />
          <path d="M512 265 L574 330 L512 395" />
        </g>
      );
    case 'dizzy':
      return (
        <g fill="none" stroke={eyeColour} strokeWidth={17} strokeLinecap="round">
          <path className="mascot-spin" d={spiral(300, 335, 52)} />
          <path className="mascot-spin rev" d={spiral(440, 355, 58)} />
        </g>
      );
    case 'overwhelmed':
      return (
        <g fill="none" stroke={eyeColour} strokeWidth={16} strokeLinecap="round">
          <path className="mascot-spin" d={spiral(255, 390, 44)} />
          <path className="mascot-spin rev" d={spiral(375, 430, 54)} />
        </g>
      );
    default:
      return (
        <g className="mascot-blink">
          <Eye x1={279} y1={236} x2={243} y2={390} c={eyeColour} />
          <Eye x1={388} y1={236} x2={352} y2={390} c={eyeColour} />
        </g>
      );
  }
}

const BODY_MOTION: Partial<Record<Face, string>> = {
  happy: 'mascot-bounce',
  overwhelmed: 'mascot-wobble',
  resting: 'mascot-breathe',
  shy: 'mascot-breathe',
};

interface Props {
  readonly mood: Mood;
  /** Width in pixels; the drawing is a little wider than tall. */
  readonly size?: number;
  /** Float, and follow the pointer with the eyes and a lean. Meant for the one large mascot on a page. */
  readonly interactive?: boolean;
  readonly tone?: Tone;
  readonly className?: string;
}

export function Mascot({ mood, size = 96, interactive = false, tone = 'blue', className }: Props) {
  const colours = TONES[tone];
  const id = useId().replace(/:/g, '');
  const face = FACE[mood];
  const svg = useRef<SVGSVGElement>(null);
  const eyes = useRef<SVGGElement>(null);
  const lean = useRef<SVGGElement>(null);
  const shine = useRef<SVGGElement>(null);

  // Look at the pointer: the face shifts towards it, the body leans a little and the glass
  // highlight drifts the other way. Values go straight to the DOM, so nothing re-renders.
  useEffect(() => {
    if (!interactive || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let px = 0;
    let py = 0;
    const apply = () => {
      frame = 0;
      const element = svg.current;
      if (element === null) return;
      const box = element.getBoundingClientRect();
      const dx = px - (box.left + box.width / 2);
      const dy = py - (box.top + box.height / 2);
      const distance = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, distance / 260);
      const ux = (dx / distance) * reach;
      const uy = (dy / distance) * reach;
      if (eyes.current !== null) eyes.current.style.transform = `translate(${(ux * 46).toFixed(1)}px, ${(uy * 34).toFixed(1)}px)`;
      if (lean.current !== null) lean.current.style.transform = `rotate(${(ux * 5).toFixed(2)}deg)`;
      if (shine.current !== null) shine.current.style.transform = `translate(${(-ux * 16).toFixed(1)}px, ${(-uy * 12).toFixed(1)}px)`;
    };
    const move = (event: PointerEvent) => {
      px = event.clientX;
      py = event.clientY;
      if (frame === 0) frame = requestAnimationFrame(apply);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [interactive]);

  return (
    <svg
      ref={svg}
      className={['mascot', interactive ? 'mascot-float' : '', className ?? ''].join(' ').trim()}
      width={size}
      height={Math.round(size * ASPECT)}
      viewBox="-30 -30 905 797"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`b${id}`} x1="422" y1="0" x2="422" y2="737" gradientUnits="userSpaceOnUse">
          <stop stopColor={colours.body[0]} />
          <stop offset="0.47" stopColor={colours.body[1]} />
          <stop offset="1" stopColor={colours.body[2]} />
        </linearGradient>
        <linearGradient id={`g${id}`} x1="365" y1="93" x2="365" y2="595" gradientUnits="userSpaceOnUse">
          <stop offset="0.1" stopColor={colours.glass} />
          <stop offset="0.53" stopColor={colours.glassMid} stopOpacity="0.3" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <filter id={`f${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
        <clipPath id={`c${id}`}>
          <path d={BODY} />
        </clipPath>
      </defs>
      <g ref={lean} className="mascot-track mascot-lean">
        <g className={BODY_MOTION[face] ?? ''}>
          <path d={BODY} fill={`url(#b${id})`} />
          <g ref={shine} className="mascot-track" clipPath={`url(#c${id})`}>
            <g className={face === 'surprised' ? 'mascot-pop' : 'mascot-glass'} filter={`url(#f${id})`}>
              <path d={face === 'surprised' ? BURST : GLASS} fill={`url(#g${id})`} opacity={face === 'surprised' ? 0.95 : 1} />
            </g>
          </g>
          <g ref={eyes} className="mascot-track">
            <FaceArt face={face} eyeColour={colours.eye} />
          </g>
        </g>
      </g>
    </svg>
  );
}
