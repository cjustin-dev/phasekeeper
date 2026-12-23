import { useState } from 'react';
import { act } from '../data/live';
import * as E from '../rules/engine';
import { phaseText } from '../rules/phases';
import { RULE_FIELDS, entryPoints } from '../rules/rules';
import type { Entry, Game, Rules } from '../rules/types';
import { SeatAvatar, MiniCards, paint } from './look';
import { Sheet, Stepper } from './Sheet';

export function RulesList({ rules }: { rules: Rules }) {
  return (
    <>
      {rules.notes.trim() && <><h3>Our own rules</h3><p className="notes">{rules.notes}</p></>}
      <dl className="rules">{RULE_FIELDS.map((f) => (
        <div key={f.key}><dt>{f.label}</dt><dd>{f.kind === 'pick' ? f.options.find(([v]) => v === rules[f.key])?.[1] : f.zero && rules[f.key] === 0 ? f.zero : rules[f.key]}</dd></div>
      ))}</dl>
    </>
  );
}
export const RulesSheet = ({ g, onClose }: { g: Game; onClose: () => void }) => <Sheet title={g.rulesName + ' rules'} onClose={onClose}><RulesList rules={g.rules} /></Sheet>;

export function PhasesSheet({ g, onClose }: { g: Game; onClose: () => void }) {
  const st = E.compute(g);
  return (
    <Sheet title="Phases" onClose={onClose}>
      <ol className="phase-list">{g.phases.map((p, i) => (
        <li key={i}><span className="num">{i + 1}</span><div><b>{phaseText(p)}</b><div className="minis"><MiniCards phase={p} /></div></div>
          <div className="here">{g.seats.map((s, k) => st.phases[k] === i && <i key={k} style={paint(s.color)}>{s.name}</i>)}</div></li>
      ))}</ol>
    </Sheet>
  );
}

/** Change anyone's score or phase by hand, so no house rule can get the table stuck. */
export function FixSheet({ g, i, turn, onClose }: { g: Game; i: number; turn: number; onClose: () => void }) {
  const st = E.compute(g);
  const last = g.phases.length - 1;
  const [total, setTotal] = useState(String(st.totals[i]));
  const [phase, setPhase] = useState(Math.min(st.phases[i], last));
  const [note, setNote] = useState('');
  const value = Number(total);
  const ok = total.trim() !== '' && Number.isInteger(value) && Math.abs(value) <= 9999;
  const bump = (n: number) => setTotal(String((ok ? value : st.totals[i]) + n));
  const save = () => { act((x) => E.adjustPlayer(x, { player: i, score: value - st.totals[i], phase: phase - Math.min(st.phases[i], last), note: note.trim() })); onClose(); };
  return (
    <Sheet title={`Fix ${g.seats[i].name}`} turn={turn} onClose={onClose}>
      <h3>Total points</h3>
      <div className="bump">
        <button onClick={() => bump(-5)}>&minus;5</button>
        <input id="fix-total" inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} aria-label="Total points" className="num" />
        <button onClick={() => bump(5)}>+5</button>
      </div>
      <h3>Phase</h3>
      <Stepper label="Phase" value={phase + 1} min={1} max={g.phases.length} onChange={(n) => setPhase(n - 1)} />
      <p className="hint">{phaseText(g.phases[phase])}</p>
      <label htmlFor="fix-note">Why? (optional)</label>
      <input id="fix-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      <button className="main" disabled={!ok} onClick={save}>Save</button>
    </Sheet>
  );
}

/** Correct a finished round. Everything after it is recalculated. */
export function EditRoundSheet({ g, r, onSave, onClose }: { g: Game; r: number; onSave: (entries: (Entry | null)[]) => void; onClose: () => void }) {
  const [rows, setRows] = useState(() => g.rounds[r].entries.map((e) => e && { entry: e, points: String(e.out ? 0 : entryPoints(e, g.rules)) }));
  const change = (i: number, f: (e: Entry) => Entry, points?: string) =>
    setRows(rows.map((x, j) => (j === i && x ? { entry: f(x.entry), points: points ?? x.points } : x)));
  const setOut = (i: number) => {
    const was = rows[i]!.entry.out;
    setRows(rows.map((x, j) => x && { ...x, entry: { ...x.entry, out: j === i && !was } }));
  };
  const valid = (x: (typeof rows)[number]) => !x || x.entry.out || (/^\d{1,3}$/.test(x.points.trim()));
  const save = () => {
    onSave(rows.map((x) => {
      if (!x) return null;
      if (x.entry.out) return { cards: [], typed: null, phased: true, out: true };
      // Keep the tapped cards when the number still matches them.
      return Number(x.points) === entryPoints(x.entry, g.rules) ? x.entry : { ...x.entry, cards: [], typed: Number(x.points) };
    }));
    onClose();
  };
  return (
    <Sheet title={`Round ${r + 1}`} onClose={onClose} wide>
      <div className="edit-round">{rows.map((x, i) => x && (
        <div key={i} className="edit-row" style={paint(g.seats[i].color)}>
          <span className="who-row"><SeatAvatar seat={g.seats[i]} /><b>{g.seats[i].name}</b></span>
          <button aria-pressed={x.entry.out} onClick={() => setOut(i)}>Went out</button>
          <button aria-pressed={x.entry.out || x.entry.phased} disabled={x.entry.out} onClick={() => change(i, (e) => ({ ...e, phased: !e.phased }))}>Phased</button>
          <input id={`edit-${i}`} aria-label={`${g.seats[i].name}'s points`} inputMode="numeric" disabled={x.entry.out} value={x.entry.out ? String(g.rules.goOut) : x.points} onChange={(e) => change(i, (y) => y, e.target.value)} />
        </div>
      ))}</div>
      <p className="hint">Totals and phases after this round are worked out again.</p>
      <button className="main" disabled={!rows.every(valid)} onClick={save}>Save round</button>
    </Sheet>
  );
}

export function FinishSheet({ g, onClose }: { g: Game; onClose: () => void }) {
  const st = E.compute(g);
  const [who, setWho] = useState<number[]>(st.leaders);
  return (
    <Sheet title="Finish the game now" onClose={onClose}>
      <p>Who won? Pick more than one for a shared win.</p>
      {g.mode === 'score' && <p className="warn">The round you are scoring now will not count.</p>}
      <div className="chips">{g.seats.map((s, i) => (
        <button key={i} className="chip" style={paint(s.color)} aria-pressed={who.includes(i)} onClick={() => setWho(who.includes(i) ? who.filter((x) => x !== i) : [...who, i])}><SeatAvatar seat={s} />{s.name}</button>
      ))}</div>
      <button className="main" disabled={!who.length} onClick={() => { act((x) => E.declareWinners(x, [...who].sort())); onClose(); }}>Finish game</button>
    </Sheet>
  );
}
