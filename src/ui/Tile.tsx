import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { act, reopenRound } from '../data/live';
import * as E from '../rules/engine';
import { cardPoints, entryPoints } from '../rules/rules';
import type { Card, Game } from '../rules/types';
import { Art, Hero, PhaseStrip, SeatAvatar, cardColor, paint } from './look';

const HAND: Card[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 'S', 'W'];
const cardName = (c: Card) => (c === 'S' ? 'Skip' : c === 'W' ? 'Wild' : String(c));
const LIP = 34; // how much of the face stays in view when it is slid aside
const GRAB = 8; // px a finger moves before it counts as a swipe
const FLICK = 0.25; // px per ms: a fast swipe counts from 20 px, a slow one from 50

type Props = {
  g: Game; st: E.Standing; i: number; turn: number; quarter: boolean; mid: boolean;
  small: boolean; tiny: boolean;
  slid: boolean; onSlide: (open: boolean) => void;
  open: boolean; onOpen: (open: boolean) => void;
  skipFrom: number | null; onSkipFrom: (i: number | null) => void;
  onFix: () => void;
};

export function Tile(p: Props) {
  const { g, st, i } = p;
  const seat = g.seats[i];
  const mine = g.current[i];
  const active = st.active.includes(i) && !st.winners;
  const play = g.mode === 'play';
  const number = Math.min(st.phases[i] + 1, g.phases.length);
  const phase = g.phases[number - 1];
  const full = p.small && active && (play ? p.slid && p.tiny : p.open && !mine.done);
  const scoring = active && !play && !mine.done && (!p.small || full);
  const nameAndTotal = <div className="r"><b>{seat.name}</b><span className="num">{st.totals[i]}</span></div>;

  return (
    <div className={`cell ${p.quarter ? 'q' : ''} ${p.mid ? 'mid' : ''} ${st.leaders.includes(i) ? 'lead' : ''} ${full ? 'open' : ''}`} data-seat={i}>
      <div className="tile" style={{ '--r': `${p.turn}deg`, ...paint(seat.color) } as CSSProperties}>
        {play && active && (
          <div className="back score" inert={!p.slid}>
            <div className="two">
              <SkipButton {...p} />
              <button onClick={p.onFix}>Fix score</button>
            </div>
            <div className="big">
              <button className={`out ${mine.entry.phased ? 'down' : 'lay'}`} onClick={() => { act((x) => E.layDown(x, i)); p.onSlide(false); }}>{mine.entry.phased ? 'Phased ✓' : 'Phase'}</button>
              <button className="out" onClick={() => { act((x) => E.goOut(x, i)); p.onSlide(false); }}>Go out</button>
            </div>
            <PhaseStrip phase={phase} number={number} right={nameAndTotal} />
          </div>
        )}
        <Face {...p} canSlide={play && active && p.skipFrom === null}>
          <Art id={seat.graphic} />
          {scoring
            ? <Hand g={g} i={i} full={full} onBack={() => p.onOpen(false)} strip={<PhaseStrip phase={phase} number={number} right={nameAndTotal} />} />
            : <Front {...p} number={number} active={active} />}
        </Face>
      </div>
    </div>
  );
}

function SkipButton({ g, i, onSkipFrom, onSlide }: Props) {
  const targets = g.seats.map((_, to) => to).filter((to) => to !== i);
  const blocked = targets.every((to) => E.skipBlock(g, i, to) !== null);
  return <button disabled={blocked} onClick={() => { onSlide(false); onSkipFrom(i); }}>{blocked ? 'No skips left' : 'Play a skip'}</button>;
}

/** The front of the tile. A sideways drag, in the direction the player sees it, slides it off its actions. */
function Face({ i, turn, slid, onSlide, canSlide, children }: Props & { canSlide: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; by: number; from: number; room: number; moved: boolean; at: [time: number, by: number][] } | null>(null);
  const swallow = useRef(false);
  const settle = () => { const f = ref.current!; f.classList.remove('drag'); f.style.transform = ''; };

  const down = (e: PointerEvent) => {
    swallow.current = false;
    if (canSlide && !drag.current) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, by: 0, from: 0, room: ref.current!.offsetWidth - LIP, moved: false, at: [[e.timeStamp, 0]] };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const a = (turn * Math.PI) / 180;
    d.by = (e.clientX - d.x) * Math.cos(a) + (e.clientY - d.y) * Math.sin(a);
    d.at = [...d.at.filter(([t]) => e.timeStamp - t < 80), [e.timeStamp, d.by]];
    if (!d.moved) {
      if (Math.abs(d.by) < GRAB) return;
      d.moved = true;
      d.from = d.by; // start moving from here, without a jump
      ref.current!.setPointerCapture(e.pointerId); // other fingers can work their own tiles meanwhile
      ref.current!.classList.add('drag');
    }
    ref.current!.style.transform = `translateX(${Math.max(-d.room, Math.min(0, (slid ? -d.room : 0) + d.by - d.from))}px)`;
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.moved) {
      swallow.current = true; // the click that follows a drag is not a tap
      settle();
      // A flick goes the way the finger was going; a slow drag by how far it got.
      const recent = d.at.filter(([t]) => e.timeStamp - t < 80);
      const speed = recent.length > 1 ? (d.by - recent[0][1]) / Math.max(1, e.timeStamp - recent[0][0]) : 0;
      if (Math.abs(speed) > FLICK && Math.abs(d.by) > 20) onSlide(speed < 0);
      else if (Math.abs(d.by) > 50) onSlide(d.by < 0);
    } else if (slid) { swallow.current = true; onSlide(false); }
  };
  return (
    <div ref={ref} className={`faceplate ${slid ? 'slid' : ''}`} data-face={i}
      onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerCancel={() => { if (drag.current) { drag.current = null; settle(); } }}
      onClickCapture={(e) => { if (swallow.current) { e.stopPropagation(); swallow.current = false; } }}>
      {children}
      {canSlide && (
        <button className="grip" onClick={() => onSlide(!slid)} aria-label={slid ? 'Hide actions' : 'Show actions'}>
          <svg viewBox="0 0 22 40" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" aria-hidden="true"><path d="M15 6 6 20l9 14" /></svg>
        </button>
      )}
    </div>
  );
}

function Front({ g, st, i, number, active, skipFrom, onSkipFrom, onOpen }: Props & { number: number; active: boolean }) {
  const seat = g.seats[i];
  const mine = g.current[i];
  const play = g.mode === 'play';
  const pending = E.pendingSkip(g, i);
  const won = st.winners?.includes(i);

  let cover: ReactNode = null;
  if (play && active) {
    const block = skipFrom === null || skipFrom === i ? null : E.skipBlock(g, skipFrom, i);
    if (skipFrom === i) cover = <button className="cover" onClick={() => onSkipFrom(null)}><em>Tap to cancel</em></button>;
    else if (skipFrom !== null && !block) cover = <button className="cover pick" onClick={() => { act((x) => E.playSkip(x, skipFrom, i)); onSkipFrom(null); }}><em>Skip {seat.name}</em></button>;
    else if (pending) cover = (
      <button className="cover sk" disabled={skipFrom !== null} onClick={() => act((x) => E.clearSkip(x, i))}>
        <NoSign /><em>{skipFrom !== null ? 'Already skipped' : `Skipped by ${g.seats[pending.from].name}. Tap to clear`}</em>
      </button>
    );
    else if (block) cover = <button className="cover" disabled><em>{block}</em></button>;
  }

  let banner: ReactNode = null;
  if (cover) banner = <div className="ban gap" />;
  else if (st.winners) banner = won ? <div className="ban go"><span className="num">{st.winners.length > 1 ? 'Shared win!' : 'Winner!'}</span></div> : null;
  else if (!active) banner = <div className="ban">Watching the tie replay</div>;
  else if (!play) banner = mine.done
    ? <button className="ban" onClick={() => { if (mine.entry.out) reopenRound(); else { act((x) => E.reopenHand(x, i)); onOpen(true); } }}>
        <span className="num">{mine.entry.out ? 'Went out!' : `+${entryPoints(mine.entry, g.rules)}`}</span> {mine.entry.out ? 'Not me' : 'Change'}
      </button>
    : <button className="ban go" onClick={() => onOpen(true)}>Tap to score your hand</button>;
  else if (mine.entry.phased) banner = <div className="ban note">✓ Phase down</div>;

  const tag = !st.winners && st.leaders.includes(i) ? (st.leaders.length > 1 ? 'Tied' : 'Leader') : null;
  return (
    <>
      <div className={`in ${banner ? 'has' : ''}`}>
        <div className="top">
          <SeatAvatar seat={seat} />
          <div className="who"><b>{seat.name}</b><div className="tags">
            {tag && <span className="tag">{tag}</span>}
            {!st.winners && E.dealer(g) === i && <span className="tag dealer">Dealer</span>}
          </div></div>
          <div className="pts"><span className="num">{st.totals[i]}</span>points</div>
        </div>
        <Hero phase={g.phases[number - 1]} number={number} />
        {banner}
      </div>
      {cover}
    </>
  );
}

const NoSign = () => (
  <svg viewBox="0 0 100 100" aria-hidden="true"><g fill="none" strokeLinecap="round">
    <path d="M50 6a44 44 0 1 0 .01 0M19 19l62 62" stroke="#fff" strokeWidth="10" />
    <path d="M50 6a44 44 0 1 0 .01 0M19 19l62 62" stroke="#e01b2b" strokeWidth="7" />
  </g></svg>
);

/** Scoring: swipe through every card and tap the ones still held, or type the number. */
function Hand({ g, i, full, onBack, strip }: { g: Game; i: number; full: boolean; onBack: () => void; strip: ReactNode }) {
  const { entry } = g.current[i];
  const [typing, setTyping] = useState(entry.typed !== null);
  const change = (c: Parameters<typeof E.editHand>[2]) => act((x) => E.editHand(x, i, c), false);
  const points = entryPoints(entry, g.rules);
  return (
    <div className="in score">
      <div className={`two ${full ? 'full' : ''}`}>
        {full && <button onClick={onBack}>Back</button>}
        <button aria-pressed={entry.phased} onClick={() => change({ phased: !entry.phased })}>{entry.phased ? 'Phased ✓' : 'I phased'}</button>
        <button onClick={() => setTyping(!typing)}>{typing ? 'Show cards' : 'Type it'}</button>
      </div>
      <div className="hand">
        {typing ? (
          <div className="pad">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => (
            <button key={d} className="num" onClick={() => change({ cards: [], typed: Math.min(999, (entry.typed ?? 0) * 10 + d) })}>{d}</button>
          ))}</div>
        ) : (
          <div className="fan">{HAND.map((c, k) => {
            const held = entry.cards.filter((x) => x === c).length;
            const look: object = c === 'S' ? { '--k': '#3a3152' } : c === 'W' ? { '--k': 'linear-gradient(135deg,var(--red) 0 25%,#e0a800 25% 50%,var(--green) 50% 75%,var(--blue) 75%)' } : { '--k': cardColor(k % 4).background, color: cardColor(k % 4).color };
            return (
              <button key={k} className={`card ${held ? 'held' : ''}`} style={{ ...look, '--a': `${((k % 3) - 1) * 2.5}deg` } as CSSProperties}
                aria-label={`${cardName(c)}, ${cardPoints(c, g.rules)} points${held ? `, holding ${held}` : ''}`}
                onClick={() => change({ typed: null, cards: [...entry.cards, c] })}>
                <small>{cardName(c).slice(0, typeof c === 'number' ? 2 : 1)}</small>
                <span className={`num ${typeof c === 'number' ? '' : 's'}`}>{cardName(c)}</span>
                {held > 0 && <i>{held}</i>}
              </button>
            );
          })}</div>
        )}
      </div>
      <div className="foot">
        <button disabled={!E.canConfirm(entry)} onClick={() => change(entry.typed !== null ? { typed: entry.typed > 9 ? Math.floor(entry.typed / 10) : null } : { cards: entry.cards.slice(0, -1) })}>Take back</button>
        <span className="sum num">{points}</span>
        <button className="done" disabled={!E.canConfirm(entry)} onClick={() => { act((x) => E.confirmHand(x, i)); onBack(); }}>Done</button>
      </div>
      {strip}
    </div>
  );
}
