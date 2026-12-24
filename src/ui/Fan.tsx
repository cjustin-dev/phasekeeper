import { useLayoutEffect, useRef, type FocusEvent, type ReactNode } from 'react';
import { useSwipe } from './drag';

// A flick slows down like ordinary phone scrolling. The curve starts at slope START, so the cards leave at the finger's speed.
const GLIDE = 1500; // ms
const START = 4.6;
const CURVE = 'cubic-bezier(.15,.69,.3,1)';
const STRETCH = 0.35; // past either end the cards follow the finger this much, then spring back

/** The hand of cards. We move it ourselves instead of scrolling: the cards are drawn once and then only shifted, which stays smooth on phones. */
export function Fan({ turn, children }: { turn: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const x = useRef(0); // where the strip is, or is gliding to
  const end = useRef(0); // the furthest it goes: 0 or less
  const grabbed = useRef(0);
  const caught = useRef(false); // the touch stopped a glide, so it is not a tap on a card

  const inside = (want: number) => Math.max(end.current, Math.min(0, want));
  // Nothing is measured here: this runs for every movement of the finger.
  const put = (want: number, ms = 0) => {
    x.current = want;
    const s = strip.current!.style;
    const transition = ms ? `transform ${ms}ms ${CURVE}` : 'none';
    if (s.transition !== transition) s.transition = transition;
    s.transform = `translateX(${want}px)`;
  };
  // Also when the phone is turned, which changes how far the strip may go.
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => { end.current = Math.min(0, box.current!.clientWidth - strip.current!.offsetWidth); put(inside(x.current)); });
    ro.observe(box.current!);
    ro.observe(strip.current!); // its cards grow with the height
    return () => ro.disconnect();
  }, []);
  const settle = () => { if (x.current !== inside(x.current)) put(inside(x.current), 400); };
  const swipe = useSwipe({
    turn, live: true,
    onDown: () => {
      const now = new DOMMatrix(getComputedStyle(strip.current!).transform).m41;
      caught.current = Math.abs(now - x.current) > 3;
      put(now);
      grabbed.current = now;
    },
    onTap: () => { settle(); return caught.current; },
    onMove: (by) => { const want = grabbed.current + by, near = inside(want); put(near + (want - near) * STRETCH); },
    onEnd: (_, speed) => {
      const far = (speed * GLIDE) / START, stop = inside(x.current + far);
      if (x.current !== inside(x.current) || Math.abs(speed) < 0.05) settle();
      // Cut short by an end: less time as well, so it still leaves at the finger's speed.
      else if (stop !== x.current) put(stop, Math.max(200, (GLIDE * (stop - x.current)) / far));
    },
    onCancel: settle,
  });
  // Keyboard: bring the focused card into view.
  const focus = (e: FocusEvent) => {
    const c = e.target as HTMLElement;
    if (c.matches(':focus-visible')) put(inside(box.current!.clientWidth / 2 - c.offsetLeft - c.offsetWidth / 2), 200);
  };
  return (
    <div ref={box} className="fan" {...swipe} onFocus={focus} onWheel={(e) => put(inside(x.current - (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY)))}>
      <div ref={strip} className="strip">{children}</div>
    </div>
  );
}
