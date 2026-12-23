import { useEffect, useState } from 'react';

/** Who sits on which side of a screen this size, and how far their tile is turned. The game and the seat check share it, so they cannot differ. */
export function seating(n: number, w: number, h: number) {
  const wide = w > h || n === 2; // the sides lie above and below each other; otherwise left and right
  const half = Math.floor(n / 2);
  return {
    wide,
    first: Array.from({ length: half }, (_, i) => i), firstTurn: wide ? 180 : 90,
    second: Array.from({ length: n - half }, (_, i) => n - 1 - i), secondTurn: wide ? 0 : -90,
  };
}

export function useWindowSize() {
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight });
  useEffect(() => {
    const f = () => setSize({ w: innerWidth, h: innerHeight });
    addEventListener('resize', f);
    return () => removeEventListener('resize', f);
  }, []);
  return size;
}
