import { useState } from 'react';
import { isOver, liveGame, openGame } from '../data/live';
import { get, getLocal, setLocal, useStore } from '../data/store';
import { newGame } from '../rules/engine';
import { withDefaults } from '../rules/rules';
import { Art, Avatar, paint } from './look';
import { go, goBack } from './nav';
import { Page } from './Page';
import { PhasePicker, officialSetup, type PhaseSetup } from './PhasePicker';
import { ProfileSheet, newId, profiles } from './Players';
import { SeatCheck } from './SeatCheck';
import { RulesPicker, officialRules, type RulesSetup } from './RulesPicker';

type Setup = { seats: string[]; dealer: string | null; phases: PhaseSetup; rules: RulesSetup };

/** Opens with everything from last time filled in, so a rematch is one tap. */
export function NewGame({ placing }: { placing: boolean }) {
  useStore();
  const [s, setS] = useState<Setup>(() => {
    const last = getLocal<Setup | null>('setup', null);
    return last
      ? { ...last, seats: last.seats.filter((id) => get('profile', id)), rules: { ...last.rules, rules: withDefaults(last.rules.rules) } }
      : { seats: [], dealer: null, phases: officialSetup(), rules: officialRules() };
  });
  const [adding, setAdding] = useState(false);
  const seats = s.seats.filter((id) => get('profile', id));
  const dealer = s.dealer && seats.includes(s.dealer) ? s.dealer : seats[0];
  const toggle = (id: string) => { setS({ ...s, seats: seats.includes(id) ? seats.filter((x) => x !== id) : seats.length < 6 ? [...seats, id] : seats }); };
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
  if (placing && seats.length > 1) return (
    <SeatCheck seats={seats.map((id) => ({ id, data: get('profile', id)! }))} onStart={start} onBack={() => goBack('new')}
      onSwap={(a, b) => setS({ ...s, dealer, seats: seats.map((x) => (x === a ? b : x === b ? a : x)) })} />
  );
  return (
    <Page title="New game" foot={<>
      {live && !isOver(live) && <span className="hint">The game you have going is kept in History.</span>}
      <button className="main start" disabled={seats.length < 2} onClick={() => go('new/seats')}>{seats.length < 2 ? 'Pick at least 2 players' : 'Next: check the seats'}</button></>}>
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
          <h2>First dealer</h2>
          <div className="chips">{seats.map((id) => { const p = get('profile', id)!; return <button key={id} className="chip" style={paint(p.color)} aria-pressed={dealer === id} onClick={() => setS({ ...s, dealer: id })}>{p.name}</button>; })}</div>
        </section>
      )}
      <section><h2>Phases</h2><PhasePicker value={s.phases} onChange={(phases) => setS({ ...s, phases })} /></section>
      <section><h2>House rules</h2><RulesPicker value={s.rules} onChange={(rules) => setS({ ...s, rules })} /></section>
      {adding && <ProfileSheet id={null} onClose={() => setAdding(false)} onSaved={toggle} />}
    </Page>
  );
}
