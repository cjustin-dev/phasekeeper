import { useState } from 'react';
import { liveId, resumeGame } from '../data/live';
import { get, list, put, remove, setLocal, useStore } from '../data/store';
import { freshen } from '../data/sync';
import { compute, roundNumber, stampFinish } from '../rules/engine';
import { allTime } from '../rules/stats';
import type { Game } from '../rules/types';
import { GameLog } from './GameLog';
import { Avatar, paint } from './look';
import { go } from './nav';
import { Page } from './Page';

const day = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const names = (g: Game, who: number[]) => who.map((i) => g.seats[i].name).join(' and ');

export function History() {
  useStore();
  const games = list('game').map((x) => x.data).sort((a, b) => b.startedAt - a.startedAt);
  return (
    <Page title="History">
      {!games.length && <p className="empty">Your games will show up here once you play one.</p>}
      <div className="games">{games.map((g) => {
        const st = compute(g);
        return (
          <button key={g.id} className={st.winners ? '' : 'going'} onClick={() => go('history/' + g.id)}>
            <b>{st.winners ? `${names(g, st.winners)} won` : `Round ${roundNumber(g)}, still going`}</b>
            <span>{day(g.startedAt)}, {g.rounds.length} {g.rounds.length === 1 ? 'round' : 'rounds'}, {g.phases.length} {g.phasesName.toLowerCase()} {g.phases.length === 1 ? 'phase' : 'phases'}, {g.rulesName.toLowerCase()} rules</span>
            <span>{g.seats.map((s, i) => ({ s, i })).sort((a, b) => st.phases[b.i] - st.phases[a.i] || st.totals[a.i] - st.totals[b.i]).map(({ s, i }) => <i key={i} style={paint(s.color)}>{s.name} {st.totals[i]}</i>)}</span>
          </button>
        );
      })}</div>
    </Page>
  );
}

export function PastGame({ id }: { id: string }) {
  useStore();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const g = get('game', id);
  if (!g) return <Page title="Game" back="history"><p className="empty">This game is not on this device.</p></Page>;
  const st = compute(g);
  return (
    <Page title={st.winners ? `${names(g, st.winners)} won` : 'Still going'} back="history">
      <p className="hint">{day(g.startedAt)}{g.finishedAt ? `, ${Math.max(1, Math.round((g.finishedAt - g.startedAt) / 60000))} minutes` : ''}</p>
      {!st.winners && <button className="main" disabled={busy} onClick={async () => { setBusy(true); await freshen(); resumeGame(id); go('game'); }}>{busy ? 'Getting the latest' : 'Continue this game here'}</button>}
      <GameLog g={g} onChange={(f) => { put('game', id, stampFinish(f(g), Date.now())); if (liveId() === id) setLocal('past', []); }} />
      <button className="sub danger" onClick={() => { if (!sure) return setSure(true); if (liveId() === id) setLocal('live', null); remove('game', id); go('history'); }}>{sure ? 'Tap again to delete this game for good' : 'Delete this game'}</button>
    </Page>
  );
}

export function Stats() {
  useStore();
  const { players, skips } = allTime(list('game').map((x) => x.data));
  const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + '%' : '0%');
  const most = Math.max(1, ...players.map((p) => p.wins));
  return (
    <Page title="Stats">
      {!players.length ? <p className="empty">Finish a game to see wins, scores and grudges here.</p> : <>
        <h2>Wins</h2>
        <div className="bars">{players.map((p) => (
          <div key={p.key} style={paint(p.color)}><span className="who-row"><Avatar profileId={p.profileId} name={p.name} colorId={p.color} /><b>{p.name}</b></span>
            <span className="track"><i style={{ width: `${(100 * p.wins) / most}%` }} /></span><span className="num">{p.wins}</span><small>of {p.games} ({pct(p.wins, p.games)})</small></div>
        ))}</div>
        <h2>Scores</h2>
        <div className="scroll"><table>
          <thead><tr><th>Player</th><th>Average</th><th>Best</th><th>Phased</th><th>Went out</th><th>Skipped</th><th>Played skips</th></tr></thead>
          <tbody>{players.map((p) => <tr key={p.key}><th>{p.name}</th><td>{Math.round(p.scoreSum / p.games)}</td><td>{p.best}</td><td>{pct(p.phased, p.rounds)}</td><td>{pct(p.outs, p.rounds)}</td><td>{p.skipped}</td><td>{p.skips}</td></tr>)}</tbody>
        </table></div>
        <p className="hint">Phased and Went out are shares of rounds played. Lower scores are better.</p>
        <h2>Who skips whom</h2>
        {!skips.size ? <p className="empty">Nobody has been skipped yet.</p> : <div className="scroll"><table className="matrix">
          <thead><tr><th>Skipped by</th>{players.map((p) => <th key={p.key}>{p.name}</th>)}</tr></thead>
          <tbody>{players.map((a) => <tr key={a.key}><th>{a.name}</th>{players.map((b) => { const n = skips.get(a.key)?.get(b.key) ?? 0; return <td key={b.key} className={a.key === b.key ? 'self' : ''} style={n ? { background: `color-mix(in srgb, var(--red) ${Math.min(100, 25 + n * 12)}%, #1c1926)` } : undefined}>{a.key === b.key ? '' : n}</td>; })}</tr>)}</tbody>
        </table></div>}
      </>}
    </Page>
  );
}
