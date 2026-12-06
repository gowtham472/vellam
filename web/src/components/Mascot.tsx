import { useEffect, useRef } from 'react';

/**
 * The cloud that speaks for Vellam: the painted cloud mascot, one image per pose. It is
 * decoration beside text that says the same thing, so it is hidden from screen readers.
 */
export type Mood = 'happy' | 'calm' | 'watch' | 'alert' | 'dizzy' | 'wink' | 'sleepy' | 'look_left' | 'look_right' | 'mail';

const POSE: Record<Mood, string> = {
  happy: 'happy',
  calm: 'calm',
  watch: 'look_right',
  alert: 'alert',
  dizzy: 'dizzy',
  wink: 'wink',
  sleepy: 'sleepy',
  look_left: 'look_left',
  look_right: 'look_right',
  mail: 'mail',
};

interface Props {
  readonly mood: Mood;
  readonly size?: number;
  /** Lean towards the pointer and float. Meant for the one large mascot on a page. */
  readonly interactive?: boolean;
  readonly className?: string;
}

const MAX_TILT = 8;

export function mascotSrc(mood: Mood, large = false): string {
  return `/mascot/${POSE[mood]}${large ? '@xl' : ''}.webp`;
}

export function Mascot({ mood, size = 96, interactive = false, className }: Props) {
  const root = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!interactive || element === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const onMove = (event: PointerEvent) => {
      const box = element.getBoundingClientRect();
      const dx = (event.clientX - (box.left + box.width / 2)) / window.innerWidth;
      const dy = (event.clientY - (box.top + box.height / 2)) / window.innerHeight;
      element.style.setProperty('--lean-x', `${(dx * MAX_TILT * 2).toFixed(2)}deg`);
      element.style.setProperty('--shift-y', `${(dy * 10).toFixed(1)}px`);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
    };
  }, [interactive]);

  return (
    <img
      ref={root}
      src={mascotSrc(mood, size > 200)}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      className={['mascot', `mascot-${mood}`, interactive ? 'mascot-live' : '', className ?? ''].join(' ').trim()}
    />
  );
}
