import { useLayoutEffect, useRef, type FocusEvent, type ReactNode } from 'react';
import { useSwipe } from './drag';

const GLIDE = 900; // ms a flick keeps going
const START = 3.5; // how steep the glide's curve starts, so the cards leave at the speed of the finger

/** The hand of cards. We move it ourselves instead of scrolling: the cards are drawn once and then only shifted, which stays smooth on phones. */
export function Fan({ turn, children }: { turn: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const x = useRef(0); // where the strip is, or is gliding to; 0 or less
  const grabbed = useRef(0);
  const caught = useRef(false); // the touch stopped a glide, so it is not a tap on a card

  const to = (want: number, ms = 0) => {
    x.current = Math.max(Math.min(0, box.current!.clientWidth - strip.current!.offsetWidth), Math.min(0, want));
    strip.current!.style.transition = ms ? `transform ${ms}ms cubic-bezier(.2,.7,.2,1)` : 'none';
    strip.current!.style.transform = `translateX(${x.current}px)`;
  };
  // Turning the phone changes how far the strip may go.
  useLayoutEffect(() => { const ro = new ResizeObserver(() => to(x.current)); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  const swipe = useSwipe({
    turn,
    onDown: () => {
      const now = new DOMMatrix(getComputedStyle(strip.current!).transform).m41;
      caught.current = Math.abs(now - x.current) > 3;
      to(now);
      grabbed.current = x.current;
    },
    onTap: () => caught.current,
    onStart: () => {},
    onMove: (by) => to(grabbed.current + by),
    onEnd: (_, speed) => { if (Math.abs(speed) > 0.05) to(x.current + (speed * GLIDE) / START, GLIDE); },
    onCancel: () => {},
  });
  // Keyboard: bring the focused card into view.
  const focus = (e: FocusEvent) => {
    const c = e.target as HTMLElement;
    if (c.matches(':focus-visible')) to(box.current!.clientWidth / 2 - c.offsetLeft - c.offsetWidth / 2, 200);
  };
  return (
    <div ref={box} className="fan" {...swipe} onFocus={focus} onWheel={(e) => to(x.current - (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY))}>
      <div ref={strip} className="strip">{children}</div>
    </div>
  );
}
