import type { ReactNode } from 'react';
import { Mascot, type Mood, type Tone } from './Mascot.tsx';

/**
 * A card whose top edge dips into a notch that cradles the mascot, with its content on a grid
 * and one action centred at the bottom. Every card of this kind puts its link in the same place,
 * styled the same way, so a page of them reads as one set.
 */
export function NotchCard({
  mood,
  tone = 'blue',
  mascotSize = 150,
  action,
  className,
  children,
}: {
  mood: Mood;
  tone?: Tone;
  mascotSize?: number;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <article className={['notch-card', className ?? ''].join(' ').trim()}>
      <div className="notch-mascot" style={{ width: mascotSize }}>
        <Mascot mood={mood} tone={tone} size={mascotSize} />
      </div>
      <div className="notch-body">{children}</div>
      {action !== undefined && <div className="notch-action">{action}</div>}
    </article>
  );
}
