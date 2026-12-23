import { useState } from 'react';
import * as E from '../rules/engine';
import type { Game } from '../rules/types';
import { TotalsChart } from './Chart';
import { paint } from './look';
import { EditRoundSheet, RulesList } from './Panels';

const count = (n: number, one: string) => `${n} ${one}${Math.abs(n) === 1 ? '' : 's'}`;

/** One match, round by round: points, phases, skips and hand-made changes. */
export function GameLog({ g, onChange }: { g: Game; onChange: (f: (g: Game) => Game) => void }) {
  const st = E.compute(g);
  const [edit, setEdit] = useState<number | null>(null);
  const fixes = (after: number) => g.adjustments.filter((a) => a.round === after);
  const skipsIn = (r: number, i: number) => g.skips.filter((s) => s.round === r && s.to === i).length;
  const FixRow = ({ after }: { after: number }) => fixes(after).map((a, k) => (
    <div className="fix" key={k}>{g.seats[a.player].name} changed by hand:{a.score ? ` ${a.score > 0 ? '+' : ''}${a.score} points` : ''}{a.phase ? ` ${a.phase > 0 ? '+' : ''}${count(a.phase, 'phase')}` : ''}{a.note && ` (${a.note})`}</div>
  ));
  return (
    <>
      {st.history.length === 0 ? <p className="empty">No rounds finished yet.</p> : (
        <div className="scroll">
          <div className="log" style={{ '--n': g.seats.length } as React.CSSProperties}>
            <div className="rn">Round</div>
            {g.seats.map((s, i) => <div className="h" key={i} style={paint(s.color)}>{st.winners?.includes(i) ? '★ ' : ''}{s.name}</div>)}
            <FixRow after={0} />
            {st.history.map((row, r) => [
              <button className="rn" key={`r${r}`} onClick={() => setEdit(r)} aria-label={`Edit round ${r + 1}`}><span className="num">{r + 1}</span>Edit</button>,
              ...row.map((c, i) => (
                <div key={`${r}-${i}`} className={c.playing ? '' : 'idle'}>
                  <span className="num">{c.total}</span>
                  {c.playing && <><span>{c.points < 0 ? c.points : `+${c.points}`}{c.out ? ' out' : ''}</span><br /><span className={c.phased ? 'ok' : 'no'}>Phase {c.phase + 1}{c.phased ? ' ✓' : ''}</span></>}
                  {skipsIn(r + 1, i) > 0 && <span className="sk">Skipped{skipsIn(r + 1, i) > 1 ? ` ×${skipsIn(r + 1, i)}` : ''}</span>}
                </div>
              )),
              <FixRow key={`f${r}`} after={r + 1} />,
            ])}
          </div>
        </div>
      )}
      {st.history.length > 0 && <><h2>Running totals</h2><TotalsChart g={g} st={st} /></>}
      <h2>Skips</h2>
      {g.skips.length ? <ul className="skips">{g.skips.map((s, k) => <li key={k}>Round {s.round}: {g.seats[s.from].name} skipped {g.seats[s.to].name}</li>)}</ul> : <p className="empty">Nobody was skipped.</p>}
      <h2>{g.rulesName} rules, {g.phasesName.toLowerCase()} phases</h2>
      <RulesList rules={g.rules} />
      {edit !== null && <EditRoundSheet key={edit} g={g} r={edit} onClose={() => setEdit(null)} onSave={(entries) => onChange((x) => E.editRound(x, edit, entries))} />}
    </>
  );
}
