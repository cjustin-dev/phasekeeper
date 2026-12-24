import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { act, liveGame, past, undo } from '../data/live';
import { useStore } from '../data/store';
import * as E from '../rules/engine';
import { cardColor, paint } from './look';
import { FinishSheet, FixSheet, PhasesSheet, RulesSheet } from './Panels';
import { GameLog } from './GameLog';
import { go } from './nav';
import { useParty } from './party';
import { seating } from './seating';
import { Sheet, X } from './Sheet';
import { soundOn, toggleSound } from './sound';
import { Tile } from './Tile';

const icon = (d: ReactNode) => <svg viewBox="0 0 24 24" aria-hidden="true">{d}</svg>;
const ICONS = {
  undo: icon(<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />),
  rounds: icon(<path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />),
  phases: icon(<><rect x="3" y="7" width="10" height="14" rx="2" /><path d="m9 4 9-1 2 14-4 1" /></>),
  rules: icon(<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h3" />),
  end: icon(<path d="M6 3v18M6 4h12l-3 4 3 4H6" />),
  finish: icon(<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H3c0 4 2 5 4 5M17 6h4c0 4-2 5-4 5M12 15v5M8 20h8" />),
  fresh: icon(<path d="M12 5v14M5 12h14" />),
  sound: icon(<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6M19.5 6a8 8 0 0 1 0 12" />),
  home: icon(<path d="m3 11 9-8 9 8M6 9v11h12V9" />),
};

/** Keeps the screen on while a game is showing. The lock is lost when the app is hidden, so it is asked for again. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const ask = async () => {
      if (document.hidden || gone || (lock && !lock.released)) return;
      try { const l = await navigator.wakeLock.request('screen'); if (gone) void l.release(); else lock = l; } catch { /* not supported, or battery saver: the game still works */ }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    addEventListener('pointerdown', ask); // some browsers only allow it after a touch
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); removeEventListener('pointerdown', ask); void lock?.release(); };
  }, []);
}

type Panel = 'rounds' | 'phases' | 'rules' | 'finish' | null;

export function Table() {
  useStore();
  useAwake();
  const shows = useParty();
  const g = liveGame();
  const ref = useRef<HTMLElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [slid, setSlid] = useState<number[]>([]); // several players can have their actions open at once
  const [open, setOpen] = useState<number | null>(null);
  const [skipFrom, setSkipFrom] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [fix, setFix] = useState<{ i: number; turn: number } | null>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width + 12, h: e.contentRect.height + 12 }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [!g]);
  const st = g && E.compute(g);
  const mode = g?.mode;
  const rounds = g?.rounds.length;
  // A new round, or its end, starts with every tile closed.
  useEffect(() => { setSlid([]); setSkipFrom(null); setOpen(null); }, [mode, rounds, g?.id]);
  useEffect(() => { if (!g) go(''); }, [!g]);
  const over = st?.winners ? `${g!.id}:${st.winners.join()}:${rounds}` : null;
  const [cheered, setCheered] = useState(over); // opening a finished game does not cheer again
  useEffect(() => { if (!over) setCheered(null); }, [over]);
  if (!g || !st) return null;

  const n = g.seats.length;
  const { w, h } = size ?? { w: innerWidth, h: innerHeight };
  const { wide, first, second, firstTurn, secondTurn } = seating(n, w, h);
  const across = Math.ceil(n / 2);
  const tw = wide ? w / across : h / across; // a tile's width as its player sees it
  const th = ((wide ? h : w) - 18) / 2;
  const small = tw < 310 || th < 300;

  const side = (ids: number[], turn: number) => (
    <section className="side">{ids.map((i, k) => (
      <Tile key={i} g={g} st={st} i={i} turn={turn} quarter={!wide} mid={k === (ids.length - 1) / 2} small={small} tiny={tw < 230} show={shows[i] ?? null}
        slid={slid.includes(i)} onSlide={(o) => setSlid((x) => (o ? [...x.filter((k) => k !== i), i] : x.filter((k) => k !== i)))}
        open={open === i} onOpen={(o) => setOpen(o ? i : open === i ? null : open)}
        skipFrom={skipFrom} onSkipFrom={(k) => { setSkipFrom(k); setSlid([]); /* every whole square is a target */ }} onFix={() => setFix({ i, turn })} />
    ))}</section>
  );
  const item = (label: string, pic: ReactNode, run: () => void, disabled = false) => <button disabled={disabled} onClick={() => { setMenu(false); run(); }}>{pic}{label}</button>;

  return (
    <main id="table" ref={ref} className={wide ? 'wide' : ''}>
      {side(first, firstTurn)}
      <div className="seam"><button id="hub" onClick={() => setMenu(true)} aria-label={`Round ${st.winners ? g.rounds.length : E.roundNumber(g)}. Open the game menu`}><span className="turn">Round<span className="num">{st.winners ? g.rounds.length : E.roundNumber(g)}</span></span></button></div>
      {side(second, secondTurn)}
      {menu && (
        <div id="menu" onClick={(e) => { if (e.target === e.currentTarget) setMenu(false); }}>
          <div className="grid">
            {item('Undo', ICONS.undo, () => { if (skipFrom !== null) setSkipFrom(null); else undo(); setSlid([]); setOpen(null); }, skipFrom === null && !past().length)}
            {item('Rounds', ICONS.rounds, () => setPanel('rounds'))}
            {item('Phases', ICONS.phases, () => setPanel('phases'))}
            {item('House rules', ICONS.rules, () => setPanel('rules'))}
            {item('End round, nobody out', ICONS.end, () => act(E.endRound), g.mode !== 'play' || !!st.winners)}
            {item('Finish game now', ICONS.finish, () => setPanel('finish'), !!st.winners)}
            {item('New game', ICONS.fresh, () => go('new'))}
            {item('Home', ICONS.home, () => go(''))}
          </div>
          <div className="low">
            <button className="x" onClick={() => setMenu(false)} aria-label="Close menu"><X /></button>
            <button className="snd" aria-label="Sounds" aria-pressed={soundOn()} onClick={toggleSound}>{ICONS.sound}<span>Sounds</span>{soundOn() ? 'On' : 'Off'}</button>
          </div>
        </div>
      )}
      {panel === 'rounds' && <Sheet title="This game" wide onClose={() => setPanel(null)}><GameLog g={g} onChange={act} /></Sheet>}
      {panel === 'phases' && <PhasesSheet g={g} onClose={() => setPanel(null)} />}
      {panel === 'rules' && <RulesSheet g={g} onClose={() => setPanel(null)} />}
      {panel === 'finish' && <FinishSheet g={g} onClose={() => setPanel(null)} />}
      {fix && <FixSheet g={g} i={fix.i} turn={fix.turn} onClose={() => setFix(null)} />}
      {over && over !== cheered && panel === null && (
        <Sheet title={st.winners!.map((i) => g.seats[i].name).join(' and ') + (st.winners!.length > 1 ? ' win!' : ' wins!')} onClose={() => setCheered(over)}>
          <Confetti />
          <ol className="podium">{g.seats.map((s, i) => ({ s, i })).sort((a, b) => +st.winners!.includes(b.i) - +st.winners!.includes(a.i) || st.phases[b.i] - st.phases[a.i] || st.totals[a.i] - st.totals[b.i]).map(({ s, i }) => (
            <li key={i} style={paint(s.color)}><b>{s.name}</b><span>{st.phases[i] >= g.phases.length ? 'Finished' : `Phase ${st.phases[i] + 1}`}</span><span className="num">{st.totals[i]}</span></li>
          ))}</ol>
          <button className="main" onClick={() => go('new')}>Play again</button>
          <button className="sub" onClick={() => { setCheered(over); setPanel('rounds'); }}>See the rounds</button>
          <button className="sub" onClick={() => { setCheered(over); undo(); }}>Undo the last score</button>
        </Sheet>
      )}
    </main>
  );
}

const Confetti = () => (
  <div className="confetti" aria-hidden="true">{Array.from({ length: 26 }, (_, i) => (
    <span key={i} className="num" style={{ ...cardColor(i % 4), left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.22}s`, animationDuration: `${2.4 + (i % 5) * 0.4}s` }}>{(i % 12) + 1}</span>
  ))}</div>
);
