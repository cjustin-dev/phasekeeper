import { useState } from 'react';
import { list, put, remove } from '../data/store';
import { OFFICIAL_PHASES, PART_LIMITS, phaseSize, phaseText } from '../rules/phases';
import { INGREDIENTS, phaseWarning, randomPhases, type Ingredient, type Level } from '../rules/random';
import type { Part, PartKind, Phase } from '../rules/types';
import { MiniCards } from './look';
import { newId } from './Players';
import { Sheet, Stepper } from './Sheet';

/** `count` phases are played. The list keeps the rest until the next reroll, so raising the count again brings them back. */
export type PhaseSetup = { source: 'official' | 'random' | 'custom'; name: string; phases: Phase[]; count: number; locks: boolean[]; use: Ingredient[]; level: Level };
export const officialSetup = (): PhaseSetup => ({ source: 'official', name: 'Official', phases: OFFICIAL_PHASES, count: 10, locks: [], use: INGREDIENTS.map(([k]) => k), level: 'normal' });
const MAX = 15;

export function PhasePicker({ value, onChange }: { value: PhaseSetup; onChange: (v: PhaseSetup) => void }) {
  const [edit, setEdit] = useState<number | null>(null);
  const [saveAs, setSaveAs] = useState<string | null>(null);
  const saved = list('phases').sort((a, b) => a.data.name.localeCompare(b.data.name));
  const shown = value.phases.slice(0, value.count);
  const reserved = /^(official|random|custom)$/i.test(saveAs?.trim() ?? '');
  const roll = (v: PhaseSetup, only?: number) => {
    const keep = v.phases.slice(0, v.count).map((p, i) => (only === undefined ? (v.locks[i] ? p : null) : i === only ? null : p));
    // Rerolling one phase swaps it for a different one of about the same difficulty.
    onChange({ ...v, source: 'random', name: 'Random', phases: randomPhases({ count: v.count, use: v.use, level: v.level }, keep, only === undefined ? [] : [v.phases[only]]) });
  };
  const setCount = (count: number) => {
    let { phases } = value;
    if (count > phases.length) {
      phases = value.source === 'random'
        ? randomPhases({ count, use: value.use, level: value.level }, phases)
        : [...phases, ...OFFICIAL_PHASES.concat(randomPhases({ count: 5, use: value.use, level: 'hard' })).slice(phases.length, count)];
    }
    onChange({ ...value, count, phases, source: value.source === 'official' && count > 10 ? 'custom' : value.source, name: value.source === 'official' && count > 10 ? 'Custom' : value.name });
  };
  const change = (i: number, p: Phase) => onChange({ ...value, source: value.source === 'random' ? 'random' : 'custom', name: value.source === 'random' ? 'Random' : 'Custom', phases: value.phases.map((x, j) => (j === i ? p : x)), locks: Object.assign([...value.locks], { [i]: true }) });
  const move = (i: number, by: number) => {
    const phases = [...value.phases];
    const locks = Array.from(phases, (_, k) => !!value.locks[k]);
    [phases[i], phases[i + by]] = [phases[i + by], phases[i]];
    [locks[i], locks[i + by]] = [locks[i + by], locks[i]];
    onChange({ ...value, source: value.source === 'random' ? 'random' : 'custom', name: value.source === 'random' ? 'Random' : 'Custom', phases, locks });
  };
  const random = value.source === 'random';
  return (
    <>
      <div className="tabs" role="group" aria-label="Which phases">
        <button aria-pressed={value.source === 'official'} onClick={() => onChange({ ...value, ...officialSetup(), use: value.use, level: value.level })}>Official</button>
        <button aria-pressed={random} onClick={() => { if (!random) roll({ ...value, locks: [] }); }}>Random</button>
        {value.source === 'custom' && <button aria-pressed>{value.name}</button>}
      </div>
      {saved.length > 0 && <div className="chips" role="group" aria-label="Saved lists">{saved.map(({ id, data }) => (
        <span className="chip saved" key={id}>
          <button onClick={() => onChange({ ...value, source: 'custom', name: data.name, phases: data.phases, count: data.phases.length, locks: [] })}>★ {data.name}</button>
          <button aria-label={`Delete ${data.name}`} onClick={() => { if (confirm(`Delete the saved list "${data.name}"?`)) remove('phases', id); }}>×</button>
        </span>
      ))}</div>}
      <div className="row"><h3>Phases to play</h3><Stepper label="Phases to play" value={value.count} min={1} max={MAX} onChange={setCount} /></div>
      {random && (
        <div className="mixer">
          <h3>What can come up</h3>
          <div className="chips">{INGREDIENTS.map(([k, name]) => {
            const on = value.use.includes(k);
            return <button key={k} className="chip" aria-pressed={on} disabled={on && value.use.length === 1} onClick={() => roll({ ...value, use: on ? value.use.filter((x) => x !== k) : [...value.use, k] })}>{name}</button>;
          })}</div>
          <h3>How hard</h3>
          <div className="tabs">{(['easy', 'normal', 'hard'] as Level[]).map((l) => <button key={l} aria-pressed={value.level === l} onClick={() => roll({ ...value, level: l })}>{l[0].toUpperCase() + l.slice(1)}</button>)}</div>
          <button className="main" onClick={() => roll(value)}>{shown.some((_, i) => value.locks[i]) ? 'Reroll the unlocked ones' : 'Reroll all'}</button>
        </div>
      )}
      <ol className="phase-list edit">{shown.map((p, i) => {
        const warn = phaseWarning(p);
        return (
          <li key={i}>
            <span className="num">{i + 1}</span>
            <button className="open-phase" onClick={() => setEdit(i)} aria-label={`Change phase ${i + 1}: ${phaseText(p)}`}><b>{phaseText(p)}</b><span className="minis"><MiniCards phase={p} /></span>{warn && <span className="warn">{warn}</span>}</button>
            {random ? (
              <span className="acts">
                <button aria-label={`Reroll phase ${i + 1}`} disabled={!!value.locks[i]} onClick={() => roll(value, i)}><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7" /></svg></button>
                <button aria-label={`Lock phase ${i + 1}`} aria-pressed={!!value.locks[i]} onClick={() => onChange({ ...value, locks: Object.assign([...value.locks], { [i]: !value.locks[i] }) })}><svg viewBox="0 0 24 24"><path d={value.locks[i] ? 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4' : 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 7.500-2'} /></svg></button>
              </span>
            ) : (
              <span className="acts">
                <button aria-label={`Move phase ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><svg viewBox="0 0 24 24"><path d="m5 15 7-7 7 7" /></svg></button>
                <button aria-label={`Move phase ${i + 1} down`} disabled={i === shown.length - 1} onClick={() => move(i, 1)}><svg viewBox="0 0 24 24"><path d="m5 9 7 7 7-7" /></svg></button>
              </span>
            )}
          </li>
        );
      })}</ol>
      {value.source !== 'official' && (saveAs === null
        ? <button className="sub" onClick={() => setSaveAs('')}>★ Save this list as a favorite</button>
        : <form className="save-as" onSubmit={(e) => { e.preventDefault(); const name = saveAs.trim(); const old = saved.find((s) => s.data.name === name); if (!name || reserved || (old && !confirm(`Replace the saved list "${name}"?`))) return; put('phases', old?.id ?? newId(), { name, phases: shown }); onChange({ ...value, name, source: random ? 'random' : 'custom' }); setSaveAs(null); }}>
            <input id="phases-name" autoFocus aria-label="Name for this list" placeholder="Name this list" maxLength={30} value={saveAs} onChange={(e) => setSaveAs(e.target.value)} /><button className="main" disabled={!saveAs.trim() || reserved}>Save</button>{reserved && <span className="warn">That name is taken</span>}</form>)}
      {edit !== null && <PhaseEditor number={edit + 1} phase={value.phases[edit]} onClose={() => setEdit(null)} onSave={(p) => { change(edit, p); setEdit(null); }} />}
    </>
  );
}

function PhaseEditor({ number, phase, onSave, onClose }: { number: number; phase: Phase; onSave: (p: Phase) => void; onClose: () => void }) {
  const [parts, setParts] = useState<Part[]>(phase);
  const set = (i: number, p: Part) => setParts(parts.map((x, j) => (j === i ? p : x)));
  const warn = parts.length ? phaseWarning(parts) : null;
  return (
    <Sheet title={`Phase ${number}`} onClose={onClose}>
      <p className="phase-now">{parts.length ? phaseText(parts) : 'Add a piece'}</p>
      {parts.map((p, i) => {
        const lim = PART_LIMITS[p.kind];
        return (
          <div className="part" key={i}>
            <select id={`part-${i}`} aria-label={`Piece ${i + 1}`} value={p.kind} onChange={(e) => { const kind = e.target.value as PartKind; const l = PART_LIMITS[kind]; set(i, { kind, n: Math.max(l.min, Math.min(l.max, p.n)) }); }}>
              {(Object.keys(PART_LIMITS) as PartKind[]).map((k) => <option key={k} value={k}>{PART_LIMITS[k].label}</option>)}
            </select>
            <Stepper label="Cards" value={p.n} min={lim.min} max={lim.max} onChange={(n) => set(i, { ...p, n })} />
            <button className="drop" aria-label={`Remove piece ${i + 1}`} disabled={parts.length === 1} onClick={() => setParts(parts.filter((_, j) => j !== i))}>×</button>
          </div>
        );
      })}
      {parts.length < 5 && <button className="sub" onClick={() => setParts([...parts, { kind: 'set', n: 3 }])}>+ Add another piece</button>}
      <p className={warn ? 'warn' : 'hint'}>{warn ? `${warn}. You can still use it.` : `Uses ${phaseSize(parts)} of the 10 cards in a hand.`}</p>
      <button className="main" onClick={() => onSave(parts)}>Use this phase</button>
    </Sheet>
  );
}
