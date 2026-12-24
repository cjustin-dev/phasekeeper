// Measures the game table at many window sizes: nothing may overflow, the center button may not cover a
// phase, name or score, and phase words and cards must stay readable. Needs the local server (see e2e.mjs).
import { createRequire } from 'node:module';
const engine = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')[process.env.BROWSER ?? 'chromium'];
const url = process.env.URL_ ?? 'http://localhost:8788/';
const K = { s: 'set', r: 'run', c: 'color', q: 'colorRun', e: 'evenOdd' };
const phase = (k) => k.split('+').map((x) => ({ kind: K[x[0]], n: +x.slice(1) }));
const LISTS = [
  ['s3+s3', 's3+r4', 's4+r4', 'r7', 'r8', 'r9'], ['s4+s4', 'c7', 's5+s2', 's5+s3', 'r9', 's4+r4'],
  ['s2+s2+s2+s2+s2', 'e10', 'q4+c3+e3', 's3+q3+e4', 'r10', 'c5+c5'],
];
const NAMES = ['Nora', 'Theodore Jr.', 'Mabel', 'Gus', 'Alexandria the Great', 'Otto'];
const COLORS = ['red', 'blue', 'yellow', 'green', 'purple', 'orange'];
const game = (n, list, mode) => ({
  id: 'g', startedAt: 1, finishedAt: null, firstDealer: n - 1, phases: LISTS[list].map(phase), rulesName: 'Official', phasesName: 'Official', declared: null, rounds: [], skips: mode === 'skip' ? Array.from({ length: n }, (_, i) => ({ round: 1, from: (i + 1) % n, to: i, cleared: false })) : [],
  rules: { low: 5, high: 10, skip: 15, wild: 25, goOut: 0, onFail: 'repeat', winner: 'first', skipsPlayed: 0, skipsTaken: 0, notes: '' },
  seats: NAMES.slice(0, n).map((name, i) => ({ profileId: null, name, color: COLORS[i], graphic: 'rays' })),
  adjustments: NAMES.slice(0, n).map((_, i) => ({ round: 0, player: i, score: 1235 - i * 5, phase: i, note: '' })),
  mode: mode === 'score' ? 'score' : 'play',
  current: NAMES.slice(0, n).map((_, i) => ({ done: mode === 'score' && i === 0, entry: { cards: [], typed: null, phased: mode === 'down' || (mode === 'score' && i === 0), out: mode === 'score' && i === 0 } })),
});
const b = await engine.launch();
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
p.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1; });
await p.goto(url);
await p.waitForSelector('dialog, .home');
let n = 0;
let bad = 0;
const sizes = [[320, 568], [360, 640], [390, 844], [430, 932], [600, 960], [744, 1133], [820, 1180], [1024, 1366]].flatMap(([a, z]) => [[a, z], [z, a]]).filter((s) => !process.env.SIZES || process.env.SIZES.split(',').includes(s.join('x'))); // SIZES=390x844,1180x820 for only those
for (const seats of [2, 3, 4, 5, 6]) for (const list of [0, 1, 2]) for (const mode of ['play', 'down', 'skip', 'actions', 'score']) {
  await p.evaluate(async (g) => {
    const db = await new Promise((ok) => { const r = indexedDB.open('phasekeeper', 1); r.onsuccess = () => ok(r.result); });
    const tx = db.transaction(['docs', 'local'], 'readwrite');
    tx.objectStore('docs').put({ key: 'game:g', kind: 'game', id: 'g', updatedAt: 1, deleted: false, dirty: false, data: g });
    for (const [key, value] of [['live', 'g'], ['asked', true], ['past', []]]) tx.objectStore('local').put({ key, value });
    await new Promise((ok) => { tx.oncomplete = ok; });
    db.close();
    history.replaceState(null, '', '#game'); // quietly: the running app has not loaded this game
  }, game(seats, list, mode));
  await p.reload();
  await p.waitForSelector('#hub');
  await p.evaluate(() => document.fonts.ready);
  await p.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(40);
    const turns = mode === 'actions' ? seats : 1;
    for (let t = 0; t < turns; t++) {
      if (mode === 'actions') { await p.evaluate((i) => document.querySelector(`[data-seat="${i}"] .grip`).click(), t); await p.waitForTimeout(20); }
      const r = await p.evaluate(({ mode, t }) => {
        const o = new Set();
        const hub = document.querySelector('#hub').getBoundingClientRect(); // the circle the round card turns in
        const open = document.querySelector('.cell.open');
        const rng = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
        const hx = hub.left + hub.width / 2, hy = hub.top + hub.height / 2;
        const hits = (q) => !open && q.width && Math.hypot(Math.max(q.left - hx, 0, hx - q.right), Math.max(q.top - hy, 0, hy - q.bottom)) < hub.width / 2 - 2;
        const over = (e, name) => { if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) o.add(`${name} over ${e.scrollWidth - e.clientWidth},${e.scrollHeight - e.clientHeight}`); };
        for (const cell of document.querySelectorAll('.cell')) {
          if (open && cell !== open) continue;
          const mine = mode === 'actions' && +cell.dataset.seat === t;
          const box = cell.querySelector(mine ? '.back' : '.in');
          over(box, mine ? 'actions' : 'tile');
          const strip = box.querySelector('.phase');
          if (strip) {
            over(strip, 'strip');
            over(strip.querySelector('.minis'), 'strip cards');
            if (hits(strip.getBoundingClientRect())) o.add('hub on strip');
          } else {
            const hero = box.querySelector('.hero');
            over(hero, 'hero');
            const hw = hero.querySelector('.hw');
            if (hw.scrollWidth > hw.clientWidth + 1 || hw.getBoundingClientRect().width === 0) o.add('words cut');
            const size = parseFloat(getComputedStyle(hw).fontSize);
            if (size < 13) o.add(`words ${size.toFixed(1)}px`);
            const mc = hero.querySelector('.mc').offsetWidth;
            if (mc < 11) o.add(`cards ${mc}px`);
            over(hero.querySelector('.hm'), 'cards');
            for (const q of ['.hn .num', '.hw', '.hm .g', '.pts .num', '.who b', '.tag']) for (const e of box.querySelectorAll(q)) {
              const c = rng(e), clip = e.getBoundingClientRect();
              const v = { left: Math.max(c.left, clip.left), right: Math.min(c.right, clip.right), top: Math.max(c.top, clip.top), bottom: Math.min(c.bottom, clip.bottom), width: c.width };
              if (hits(v)) o.add('hub on ' + q);
            }
          }
          for (const e of box.querySelectorAll('button')) {
            const m = Math.min(e.offsetWidth, e.offsetHeight);
            if (m < 34) o.add(`button "${e.textContent.slice(0, 12)}" ${m}px`);
            if (!e.classList.contains('card') && e.scrollWidth > e.clientWidth + 1) o.add(`button "${e.textContent.slice(0, 12)}" cut`);
          }
          const card = box.querySelector('.card');
          if (card && card.offsetHeight < 56) o.add(`hand card ${card.offsetHeight}px`);
        }
        return [...o];
      }, { mode, t });
      n++;
      if (r.length) { bad++; console.log(`${width}x${height} ${seats}p list${list} ${mode}${mode === 'actions' ? t : ''}: ${r.join('; ')}`); }
      if (mode === 'actions') await p.evaluate((i) => document.querySelector(`[data-seat="${i}"] .grip`).click(), t);
    }
  }
}
console.log(`${n} layouts, ${bad} with problems`);
if (bad || !n) process.exitCode = 1;
await b.close();
