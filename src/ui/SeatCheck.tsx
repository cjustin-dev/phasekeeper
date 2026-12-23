import { useState, type CSSProperties } from 'react';
import type { Profile } from '../data/store';
import { Art, Avatar, paint } from './look';
import { seating, useWindowSize } from './seating';

/** The table as it will be, before the game starts: every name faces the person who sits there. Tap two to swap them. */
export function SeatCheck({ seats, onSwap, onStart, onBack }: { seats: { id: string; data: Profile }[]; onSwap: (a: string, b: string) => void; onStart: () => void; onBack: () => void }) {
  const { w, h } = useWindowSize();
  const [moving, setMoving] = useState<string | null>(null);
  const { wide, first, second, firstTurn, secondTurn } = seating(seats.length, w, h);
  const from = seats.find((s) => s.id === moving);
  const tap = (id: string) => {
    if (moving && moving !== id) onSwap(moving, id);
    setMoving(moving ? null : id);
  };
  const side = (ids: number[], turn: number) => (
    <section className="side">{ids.map((i) => {
      const { id, data } = seats[i];
      return (
        <div className={`cell ${wide ? '' : 'q'}`} key={i} data-seat={i}>
          <div className="tile" style={{ '--r': `${turn}deg`, ...paint(data.color) } as CSSProperties}>
            <button className="faceplate place" aria-pressed={moving === id} onClick={() => tap(id)}>
              <Art id={data.graphic} />
              <Avatar profileId={id} name={data.name} colorId={data.color} />
              <b>{data.name}</b>
              <span>{!from ? 'Not your seat? Tap to swap' : moving === id ? 'Now tap the other player' : `Swap with ${from.data.name}`}</span>
            </button>
          </div>
        </div>
      );
    })}</section>
  );
  return (
    <main id="table" className={wide ? 'wide' : ''}>
      {side(first, firstTurn)}
      <div className="seam"><div id="ready"><button className="go" onClick={onStart}>Start</button><button className="no" onClick={onBack}>Back</button></div></div>
      {side(second, secondTurn)}
    </main>
  );
}
