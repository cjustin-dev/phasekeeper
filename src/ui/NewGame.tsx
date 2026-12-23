import { useState } from 'react';
import { isOver, liveGame, openGame } from '../data/live';
import { get, getLocal, setLocal, useStore } from '../data/store';
import { newGame } from '../rules/engine';
import { withDefaults } from '../rules/rules';
import { Art, Avatar, paint } from './look';
import { go } from './nav';
import { Page } from './Page';
import { PhasePicker, officialSetup, type PhaseSetup } from './PhasePicker';
import { ProfileSheet, newId, profiles } from './Players';
import { RulesPicker, officialRules, type RulesSetup } from './RulesPicker';

type Setup = { seats: string[]; dealer: string | null; phases: PhaseSetup; rules: RulesSetup };

/** Opens with everything from last time filled in, so a rematch is one tap. */
export function NewGame() {
  useStore();
  const [s, setS] = useState<Setup>(() => {
    const last = getLocal<Setup | null>('setup', null);
    return last
      ? { ...last, seats: last.seats.filter((id) => get('profile', id)), rules: { ...last.rules, rules: withDefaults(last.rules.rules) } }
      : { seats: [], dealer: null, phases: officialSetup(), rules: officialRules() };
  });
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<string | null>(null);
  const seats = s.seats.filter((id) => get('profile', id));
  const dealer = s.dealer && seats.includes(s.dealer) ? s.dealer : seats[0];
  const toggle = (id: string) => { setMoving(null); setS({ ...s, seats: seats.includes(id) ? seats.filter((x) => x !== id) : seats.length < 6 ? [...seats, id] : seats }); };
  const seatTap = (id: string) => {
    if (moving === null) return setMoving(id);
    if (moving !== id) setS({ ...s, seats: seats.map((x) => (x === id ? moving : x === moving ? id : x)) });
    setMoving(null);
  };
  const live = liveGame();
  const start = () => {
    const setup = { ...s, seats, dealer };
    setLocal('setup', { ...setup, dealer: null });
    openGame(newGame({
      id: newId(), now: Date.now(), firstDealer: seats.indexOf(dealer), phases: s.phases.phases.slice(0, s.phases.count), rules: s.rules.rules, rulesName: s.rules.name, phasesName: s.phases.name,
      seats: seats.map((id) => { const p = get('profile', id)!; return { profileId: id, name: p.name, color: p.color, graphic: p.graphic }; }),
    }));
    go('game');
  };
  const half = Math.floor(seats.length / 2);
  // Same places as on the table: the first half along the top, the rest along the bottom, going round.
  const rows = [seats.slice(0, half), seats.slice(half).reverse()];
  return (
    <Page title="New game" foot={<>
      {live && !isOver(live) && <span className="hint">The game you have going is kept in History.</span>}
      <button className="main start" disabled={seats.length < 2} onClick={start}>{seats.length < 2 ? 'Pick at least 2 players' : 'Start game'}</button></>}>
      <section>
        <h2>Who is playing?</h2>
        <div className="tiles small">
          {profiles().map(({ id, data }) => {
            const on = seats.includes(id);
            return <button key={id} className="ptile" style={paint(data.color)} aria-pressed={on} disabled={!on && seats.length >= 6} onClick={() => toggle(id)}><Art id={data.graphic} /><Avatar profileId={id} name={data.name} colorId={data.color} /><b>{data.name}</b>{on && <span className="tick">✓</span>}</button>;
          })}
          <button className="ptile add" onClick={() => setAdding(true)}><span className="num">+</span><b>Add a player</b></button>
        </div>
      </section>
      {seats.length > 1 && (
        <section>
          <h2>Who sits where?</h2>
          <p className="hint">{moving ? 'Now tap who to swap with.' : 'Tap two players to swap their seats.'}</p>
          <div className="seats">{rows.map((row, r) => <div key={r}>{row.map((id) => {
            const p = get('profile', id)!;
            return <button key={id} style={paint(p.color)} aria-pressed={moving === id} onClick={() => seatTap(id)}>{p.name}</button>;
          })}</div>)}</div>
          <h3>First dealer</h3>
          <div className="chips">{seats.map((id) => { const p = get('profile', id)!; return <button key={id} className="chip" style={paint(p.color)} aria-pressed={dealer === id} onClick={() => setS({ ...s, dealer: id })}>{p.name}</button>; })}</div>
        </section>
      )}
      <section><h2>Phases</h2><PhasePicker value={s.phases} onChange={(phases) => setS({ ...s, phases })} /></section>
      <section><h2>House rules</h2><RulesPicker value={s.rules} onChange={(rules) => setS({ ...s, rules })} /></section>
      {adding && <ProfileSheet id={null} onClose={() => setAdding(false)} onSaved={toggle} />}
    </Page>
  );
}
