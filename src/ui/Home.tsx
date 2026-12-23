import { useState } from 'react';
import { isOver, liveGame } from '../data/live';
import { getLocal, setLocal, storageFailed, useStore } from '../data/store';
import { syncNow, syncState, unlock } from '../data/sync';
import { roundNumber } from '../rules/engine';
import { cardColor } from './look';
import { go } from './nav';
import { Sheet } from './Sheet';

export function PasscodeSheet({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const done = () => { setLocal('asked', true); onClose(); };
  return (
    <Sheet title="Household passcode" onClose={done}>
      <p>Enter it once on this device to share players, photos and history with your other devices.</p>
      <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await unlock(code); setBusy(false); if (r.ok) done(); else setError(r.message); }}>
        <label htmlFor="passcode">Passcode</label>
        <input id="passcode" type="password" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="main" disabled={!code.trim() || busy}>{busy ? 'Checking' : 'Unlock'}</button>
      </form>
      <button className="sub" onClick={done}>Play without syncing for now</button>
    </Sheet>
  );
}

const SYNC = { off: 'Not syncing. Enter the passcode', locked: 'The passcode changed. Enter the new one', setup: 'The server has no passcode yet', syncing: 'Syncing', ok: 'Everything is synced', offline: 'Offline. Saved here, will sync later' };

export function Home({ update }: { update: (() => void) | null }) {
  useStore();
  const [ask, setAsk] = useState(() => !getLocal('asked', false) && !getLocal('unlocked', false));
  const g = liveGame();
  const going = g && !isOver(g) ? g : null;
  const state = syncState();
  const needsCode = state === 'off' || state === 'locked' || state === 'setup';
  return (
    <div className="home">
      <header>
        <div className="logo" aria-hidden="true">{[3, 7, 10, 1].map((n, i) => <span key={n} className="num" style={{ ...cardColor(i), transform: `rotate(${(i - 1.5) * 9}deg) translateY(${Math.abs(i - 1.5) * 5}%)` }}>{n}</span>)}</div>
        <h1>Phasekeeper</h1>
      </header>
      <nav className={going ? 'going' : ''}>
        {going && <button className="cont" onClick={() => go('game')}>Continue<small>Round {roundNumber(going)}: {going.seats.map((s) => s.name).join(', ')}</small></button>}
        <button className="new" onClick={() => go('new')}>New game</button>
        <button className="players" onClick={() => go('players')}>Players</button>
        <button className="history" onClick={() => go('history')}>History</button>
        <button className="stats" onClick={() => go('stats')}>Stats</button>
      </nav>
      <footer>
        {storageFailed && <p className="error" role="alert">This device is not letting the app save. A refresh would lose your game. Private browsing or a full device can cause this.</p>}
        {update && <button className="sub" onClick={update}>A new version is ready. Tap to update</button>}
        <button className={`sync ${state}`} onClick={() => (needsCode ? setAsk(true) : void syncNow())}>{SYNC[state]}</button>
      </footer>
      {ask && <PasscodeSheet onClose={() => setAsk(false)} />}
    </div>
  );
}
