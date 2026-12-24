import { useRef, type MouseEvent, type PointerEvent } from 'react';

const GRAB = 8; // px a finger moves before it counts as a swipe
const RECENT = 80; // ms that decide how fast the finger was going when it let go

type Drag = { id: number; x: number; y: number; by: number; from: number; moved: boolean; at: [time: number, by: number][] };

/**
 * A sideways swipe as the player on that side sees it (`turn` is how far their tile is rotated). Every element follows its
 * own finger, so several players can swipe at once. `by` starts at 0 where the swipe begins, so nothing jumps; `total` includes the first few px.
 * `live` moves from the very first px, also while it may still turn out to be a tap.
 */
export function useSwipe(o: { turn: number; enabled?: boolean; live?: boolean; onDown?: () => void; onStart?: () => void; onMove: (by: number) => void; onEnd: (total: number, speed: number) => void; onCancel: () => void; onTap?: () => boolean }) {
  const drag = useRef<Drag | null>(null);
  const swallow = useRef(false);
  return {
    onPointerDown(e: PointerEvent) {
      swallow.current = false;
      if (o.enabled === false || drag.current) return;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, by: 0, from: 0, moved: false, at: [[e.timeStamp, 0]] };
      o.onDown?.();
    },
    onPointerMove(e: PointerEvent) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      if (!e.buttons) { drag.current = null; o.onCancel(); return; } // a mouse let go outside, which we were not told
      const a = (o.turn * Math.PI) / 180;
      d.by = (e.clientX - d.x) * Math.cos(a) + (e.clientY - d.y) * Math.sin(a);
      d.at = [...d.at.filter(([t]) => e.timeStamp - t < RECENT), [e.timeStamp, d.by]];
      if (!d.moved) {
        if (Math.abs(d.by) < GRAB) { if (o.live) o.onMove(d.by); return; }
        d.moved = true;
        if (!o.live) d.from = d.by;
        e.currentTarget.setPointerCapture(e.pointerId); // other fingers can work their own tiles meanwhile
        o.onStart?.();
      }
      o.onMove(d.by - d.from);
    },
    onPointerUp(e: PointerEvent) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      if (!d.moved) { swallow.current = o.onTap?.() ?? false; return; }
      swallow.current = true; // the click that follows a drag is not a tap
      const recent = d.at.filter(([t]) => e.timeStamp - t < RECENT);
      o.onEnd(d.by, recent.length > 1 ? (d.by - recent[0][1]) / Math.max(1, e.timeStamp - recent[0][0]) : 0);
    },
    onPointerCancel(e: PointerEvent) {
      if (drag.current?.id !== e.pointerId) return;
      drag.current = null;
      o.onCancel();
    },
    onClickCapture(e: MouseEvent) { if (swallow.current && e.detail) e.stopPropagation(); swallow.current = false; } /* detail 0: a key press, never the end of a swipe */,
  };
}
