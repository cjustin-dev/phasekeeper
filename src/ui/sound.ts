import { getLocal, setLocal } from '../data/store';

/** Small sounds made on the spot, so there are no files to load. Off until someone turns them on, on this device only. */
export const soundOn = () => getLocal('sound', false);
export function toggleSound() {
  setLocal('sound', !soundOn());
  if (soundOn()) play('chime'); // so you hear what you turned on
  else sleep();
}

let ctx: AudioContext | null = null;
let asleep = true; // what we last asked for; the context's own state follows a moment later

function note(c: AudioContext, freq: number, at: number, length: number, volume: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(volume, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + length);
}

const SOUNDS = {
  /** A card flicked onto a pile: a very short puff of noise. */
  flick(c: AudioContext, t: number) {
    const b = c.createBuffer(1, Math.round(c.sampleRate * 0.05), c.sampleRate);
    const d = b.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / d.length) ** 3;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b;
    f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.8;
    g.gain.value = 0.45;
    s.connect(f).connect(g).connect(c.destination);
    s.start(t);
  },
  chime(c: AudioContext, t: number) { [659, 880, 1319].forEach((f, k) => note(c, f, t + k * 0.09, 0.5, 0.2)); },
  fanfare(c: AudioContext, t: number) {
    [[523, 0], [523, 0.14], [523, 0.28], [659, 0.42], [523, 0.64], [659, 0.78]].forEach(([f, at]) => note(c, f, t + at, 0.3, 0.2));
    [784, 988, 1175].forEach((f) => note(c, f, t + 0.94, 1.3, 0.14));
  },
};

/** Starts the speaker, or wakes it. Firefox can need a second for that, so it happens before there is a sound to play. */
function wake(): Promise<AudioContext> | null {
  if (!soundOn() || document.hidden) return null;
  try {
    if (!ctx) {
      // Safari: play along with other music, and stay quiet when the phone is on silent.
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'ambient';
      ctx = new AudioContext();
    }
    const c = ctx;
    if (!asleep && c.state === 'running') return Promise.resolve(c);
    asleep = false;
    const woken = c.resume().then(() => c);
    woken.catch(() => {}); // refused: the next touch asks again
    return woken;
  } catch { return null; /* no sound on this device: the game goes on */ }
}

function sleep() {
  asleep = true;
  void ctx?.suspend().catch(() => {});
}

/** While the table is showing: awake as soon as the browser allows it (some want a touch first), asleep when the app is hidden or the table closed. */
export function keepAwake() {
  const touch = () => void wake();
  const seen = () => { if (document.hidden) sleep(); else touch(); };
  touch();
  // Some browsers count a touch when the finger lands, others when it lifts.
  addEventListener('pointerdown', touch, true);
  addEventListener('pointerup', touch, true);
  document.addEventListener('visibilitychange', seen);
  return () => { removeEventListener('pointerdown', touch, true); removeEventListener('pointerup', touch, true); document.removeEventListener('visibilitychange', seen); sleep(); };
}

export function play(name: keyof typeof SOUNDS) {
  const asked = performance.now();
  // A sound the browser held back for long is dropped, not played late.
  wake()?.then((c) => { if (!asleep && performance.now() - asked < 2500) SOUNDS[name](c, c.currentTime + 0.01); }).catch(() => {});
}
