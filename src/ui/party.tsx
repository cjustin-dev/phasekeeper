import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { onAct } from '../data/live';
import { moments, type Moved } from '../rules/moments';
import type { Game } from '../rules/types';
import { Hero } from './look';
import { keepAwake, play } from './sound';

/** One player's show: a burst for a phase laid down, or the old phase turning into the new one. */
export type Show = { id: number; up: Moved | null };
const LASTS = 2800; // ms, a little longer than the longest animation in table.css

/** Watches the taps at this table, plays their sounds and says which tiles have something to show. */
export function useParty(): Record<number, Show> {
  const [shows, setShows] = useState<Record<number, Show>>({});
  const next = useRef(0);
  useEffect(keepAwake, []);
  useEffect(() => {
    const timers = new Set<number>();
    const stop = onAct((a, b) => {
      const m = moments(a, b);
      if (m.won) play('fanfare');
      else if (m.laid.length) play('chime');
      else if (m.counted) play('flick');
      const fresh: [number, Show][] = [...m.laid.map((i) => [i, null] as const), ...m.up.map((u) => [u.i, u] as const)].map(([i, up]) => [i, { id: ++next.current, up }]);
      if (!fresh.length) return;
      setShows((s) => ({ ...s, ...Object.fromEntries(fresh) }));
      const t = window.setTimeout(() => {
        timers.delete(t);
        setShows((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => !fresh.some(([, f]) => f.id === v.id))));
      }, LASTS);
      timers.add(t);
    });
    return () => { stop(); timers.forEach(clearTimeout); };
  }, []);
  return shows;
}

/** Little cards in the player's color fly out from behind the phase. */
export const Burst = () => (
  <div className="burst" aria-hidden="true">{Array.from({ length: 12 }, (_, k) => {
    const a = ((k + (k % 2) * 0.3) / 12) * 2 * Math.PI;
    const far = k % 2 ? 46 : 36;
    return <span key={k} style={{ '--x': `${Math.cos(a) * far}cqw`, '--y': `${Math.sin(a) * far}cqh`, '--a': `${(k % 2 ? 1 : -1) * (120 + k * 17)}deg` } as CSSProperties}>★</span>;
  })}</div>
);

/** Lies over the phase on the tile: the finished phase turns over like a card and shows the new one, then fades. */
export const Flip = ({ g, up }: { g: Game; up: Moved }) => (
  <div className="flip" aria-hidden="true">
    <div className="side-a"><Hero phase={g.phases[up.from - 1]} number={up.from} />{up.phased && <i>✓</i>}</div>
    <div className="side-b"><Hero phase={g.phases[up.to - 1]} number={up.to} /></div>
  </div>
);
