// Drives the built app like a family would, with touch, on two "devices".
// First: npm run preview (with PASSCODE=test cards in .dev.vars and a fresh .wrangler folder).
// The sound checks need a sound device; without one Firefox did not start its audio (a PulseAudio null sink will do).
// Then:  PLAYWRIGHT=/path/to/playwright node tools/e2e.mjs [folder for screenshots]
import { createRequire } from 'node:module';
import net from 'node:net';
const which = process.env.BROWSER ?? 'chromium'; // or webkit (Safari's engine), firefox: there a mouse stands in for swiping fingers
const engine = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')[which];
const URL_ = process.env.URL_ ?? 'http://localhost:8788/';
// The tablet goes through this relay, so its connection can really be cut. (WebKit's pretend-offline mode also blocks the saved app.)
const RELAY = 8789;
const open = new Set();
const relay = net.createServer((a) => { const b = net.connect(+new URL(URL_).port, 'localhost'); for (const [x, y] of [[a, b], [b, a]]) { open.add(x); x.pipe(y); x.on('error', () => {}); x.on('close', () => { open.delete(x); y.destroy(); }); } });
const connect = () => new Promise((ok) => relay.listen(RELAY, ok));
const cut = () => { relay.close(); for (const s of open) s.destroy(); };
await connect();
const out = process.argv[2];
let failed = 0;
let passed = 0;
const eq = (name, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) passed++; else { failed++; console.log(`FAIL ${name}\n  got  ${a}\n  want ${b}`); } };
const browser = await engine.launch();

async function device(name, width, height) {
  const c = await browser.newContext({ viewport: { width, height }, hasTouch: true, ...(which === 'firefox' ? {} : { isMobile: true }) });
  const p = await c.newPage();
  p.setDefaultTimeout(8000);
  // WebKit also reports a request that was cut off here, even when the app catches it; one it does not catch is a rejection.
  await p.addInitScript(() => addEventListener('unhandledrejection', (e) => console.error('UNHANDLED ' + e.reason)));
  // Counts the notes and puffs of noise that are really started.
  await p.addInitScript(() => { window.heard = { notes: 0, flicks: 0 }; for (const [T, k] of [[OscillatorNode, 'notes'], [AudioBufferSourceNode, 'flicks']]) { const go = T.prototype.start; T.prototype.start = function (...a) { window.heard[k]++; return go.apply(this, a); }; } });
  p.on('console', (m) => { if (m.text().startsWith('UNHANDLED')) { failed++; console.log(`FAIL ${name} ${m.text()}`); } });
  p.on('pageerror', (e) => { if (which === 'webkit' && /\/api\/sync due to access control/.test(e.message)) return; failed++; console.log(`FAIL ${name} page error: ${e.message}`); });
  p.on('dialog', (d) => d.accept());
  const cdp = which === 'chromium' ? await c.newCDPSession(p) : null;
  const touch = async (type, pts) => {
    if (cdp) return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    if (type === 'touchEnd') return p.mouse.up();
    await p.mouse.move(pts[0].x, pts[0].y);
    if (type === 'touchStart') await p.mouse.down();
  };
  const d = {
    c, p, touch,
    shot: (n) => out && p.screenshot({ path: `${out}/${name}-${n}.png` }),
    btn: (n, root = p) => root.getByRole('button', { name: n, exact: true }),
    seat: (i) => p.locator(`[data-seat="${i}"]`),
    /** Swipes a tile sideways as its own player sees it: dir -1 opens the actions, 1 closes them. */
    async swipe(i, dir = -1, sel = `[data-face="${i}"]`, rest = 360) {
      const q = await p.locator(sel).evaluate((f) => { const r = f.getBoundingClientRect(); const a = (parseFloat(f.closest('.tile').style.getPropertyValue('--r')) * Math.PI) / 180; const lip = f.classList.contains('slid') ? f.offsetWidth / 2 - 17 + 45 : 0; /* an open face only shows its edge */ return { x: r.x + r.width / 2 + lip * Math.cos(a), y: r.y + r.height / 2 + lip * Math.sin(a), a }; });
      const at = (k) => [{ x: q.x + dir * k * Math.cos(q.a), y: q.y + dir * k * Math.sin(q.a) }];
      await touch('touchStart', at(-45));
      for (let k = -35; k <= 55; k += 10) { await touch('touchMove', at(k)); await p.waitForTimeout(12); }
      await touch('touchEnd', []);
      await p.waitForTimeout(rest);
    },
    async act(i, name) { await d.swipe(i); await d.btn(name, d.seat(i)).tap(); await p.waitForTimeout(260); },
    /** Swipes the hand until the card is well in view, then taps it. */
    async card(i, n) {
      const where = () => p.evaluate(([i, n]) => { const f = document.querySelector(`[data-seat="${i}"] .fan`), c = f.querySelectorAll('.card')[n], x = new DOMMatrix(getComputedStyle(f.firstChild).transform).m41; const l = c.offsetLeft + x, r = l + c.offsetWidth * 0.8; return l < 0 ? 1 : r > f.clientWidth ? -1 : 0; }, [i, n]);
      for (let k = 0, dir; k < 20 && (dir = await where()); k++) { await d.swipe(i, dir, `[data-seat="${i}"] .fan`); await p.waitForTimeout(1300); }
      await d.seat(i).locator('.card').nth(n).tap({ position: await d.seat(i).locator('.card').nth(n).evaluate((e) => ({ x: e.getBoundingClientRect().width / 2, y: e.getBoundingClientRect().height / 2 })) });
    },
    async score(i, cards, phased) {
      const open = d.btn('Tap to score your hand', d.seat(i));
      if (await open.count()) await open.tap();
      for (const c of cards) await d.card(i, c === 'S' ? 12 : c === 'W' ? 13 : c - 1);
      if (phased) await d.btn('I phased', d.seat(i)).tap();
      await d.btn('Done', d.seat(i)).tap();
    },
    totals: () => p.locator('[data-seat]').evaluateAll((x) => x.sort((a, b) => a.dataset.seat - b.dataset.seat).map((e) => +e.querySelector('.pts .num, .r .num').textContent)),
    phases: () => p.locator('[data-seat]').evaluateAll((x) => x.map((e) => [e.dataset.seat, +e.querySelector('.hn .num, .phase .n .num').textContent]).sort((a, b) => a[0] - b[0]).map((q) => q[1])),
    round: async () => +(await p.locator('#hub .num').innerText()),
    async menu(name) { await p.locator('#hub').tap(); await d.btn(name, p.locator('#menu')).tap(); await p.waitForTimeout(120); },
    close: () => d.btn('Close', p.locator('dialog').last()).tap(),
  };
  return d;
}

const A = await device('tablet', 1180, 820);
const { p } = A;
await p.goto(`http://localhost:${RELAY}/`);
await A.shot('01-passcode');
await p.fill('#passcode', 'nope'); await A.btn('Unlock').tap();
eq('wrong passcode', await p.locator('.error').innerText(), 'That is not it. 4 tries left.');
await p.fill('#passcode', 'test cards'); await A.btn('Unlock').tap();
await p.waitForSelector('.sync.ok'); passed++;
await A.shot('02-home');

// players, one with a photo that arrives large and leaves small
await A.btn('Players').tap();
for (const [i, name] of ['Nora', 'Theo', 'Mabel', 'Gus'].entries()) {
  await A.btn('+ Add a player').tap();
  await p.fill('#player-name', name);
  if (i === 1) {
    const png = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 3000, 2000); g.addColorStop(0, '#fa0'); g.addColorStop(1, '#06f'); x.fillStyle = g; x.fillRect(0, 0, 3000, 2000); x.fillStyle = '#fff'; x.beginPath(); x.arc(1500, 1000, 600, 0, 7); x.fill(); return c.toDataURL('image/png').split(',')[1]; });
    await p.setInputFiles('#player-photo', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await p.waitForSelector('.preview img');
    const size = await p.locator('.preview img').evaluate((e) => [e.src.length < 40000, e.naturalWidth, e.naturalHeight]);
    eq('photo shrunk', size, [true, 256, 256]);
    await A.shot('03-player');
  }
  await A.btn('Save player').tap();
}
eq('players saved', await p.locator('.ptile:not(.add) b').allInnerTexts(), ['Nora', 'Theo', 'Mabel', 'Gus']);
await A.btn('Back').tap();

// new game: 3 phases, a house rule, a swapped seat
await A.btn('New game').tap();
eq('cannot start alone', await p.locator('.start').isDisabled(), true);
for (const n of ['Nora', 'Theo', 'Mabel', 'Gus']) await p.locator('.ptile', { hasText: n }).tap();
await p.locator('.chips .chip', { hasText: 'Theo' }).tap();
for (let i = 0; i < 7; i++) await A.btn('Phases to play: less').tap();
eq('official phases', await p.locator('.phase-list b').allInnerTexts(), ['2 sets of 3', 'Set of 3 + run of 4', 'Set of 4 + run of 4']);
await A.shot('04-new-game');
await A.btn('Change the rules').tap();
for (let i = 0; i < 1; i++) await A.btn('Skips a player can play each round: more').tap();
await p.fill('#rules-notes', 'Wilds can be played as Skips');
await A.btn('★ Save these rules').tap(); await p.fill('#rules-name', 'Family'); await A.btn('Save').tap();
eq('rules saved as a preset', await p.locator('.chip.saved button').first().innerText(), '★ Family');
await A.shot('05-rules');
await p.locator('.start').tap();
// the seat check: the same places and directions as in the game that follows
const places = (q, name) => q.locator('[data-seat]').evaluateAll((x, name) => x.map((e) => { const r = e.getBoundingClientRect(); return [e.querySelector(name).textContent, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), e.querySelector('.tile').style.getPropertyValue('--r')]; }), name);
await p.waitForSelector('#ready'); await A.shot('05b-seats');
await A.seat(2).tap();
eq('tells everyone what to do', await p.locator('.place span').allInnerTexts(), ['Swap with Mabel', 'Swap with Mabel', 'Swap with Mabel', 'Now tap the other player']);
await A.seat(3).tap();
eq('seats swapped', await p.locator('.place b').allInnerTexts(), ['Nora', 'Theo', 'Mabel', 'Gus']);
const planned = await places(p, '.place b');
await A.btn('Back').tap(); await p.waitForSelector('.start'); eq('back keeps the players', await p.locator('.ptile[aria-pressed=true]').count(), 4);
await p.goBack(); await p.waitForTimeout(200); eq('the back button does not reopen the seat check', [await p.locator('#ready').count(), await p.locator('.ptile[aria-pressed=true]').count()], [0, 4]);
await p.locator('.start').tap(); await A.btn('Start').tap();
await p.waitForSelector('#hub');
await A.shot('06-table');
eq('the game sits people where the seat check did', await places(p, '.who b'), planned);
eq('start', [await A.round(), await A.totals(), await A.phases()], [1, [0, 0, 0, 0], [1, 1, 1, 1]]);
eq('dealer', await p.locator('[data-seat]', { has: p.locator('.tag.dealer') }).locator('.who b').innerText(), 'Theo');

// the round card sits on the seam between the sides, also when a status bar pushes the table down, and turns once a minute
const seam = (q = p) => q.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); const [a, b] = [...document.querySelectorAll('.side')].map((e) => e.getBoundingClientRect()); const h = r('#hub'), c = r('#hub .turn'); const stacked = b.top >= a.bottom; const mid = stacked ? [(a.left + a.right) / 2, (a.bottom + b.top) / 2] : [(a.right + b.left) / 2, (a.top + a.bottom) / 2]; return [h, c].map((x) => [Math.abs(x.left + x.width / 2 - mid[0]) < 0.6, Math.abs(x.top + x.height / 2 - mid[1]) < 0.6]); });
eq('round card centered', await seam(), [[true, true], [true, true]]);
await p.addStyleTag({ content: '#table{padding-top:40px!important}' });
eq('round card centered under a status bar', await seam(), [[true, true], [true, true]]);
await p.locator('style').last().evaluate((e) => e.remove());
const angle = () => p.locator('#hub .turn').evaluate((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.atan2(m.b, m.a) * 180 / Math.PI; });
const a0 = await angle(); await p.waitForTimeout(2000); const turned = (await angle() - a0 + 360) % 360;
eq('about 6 degrees a second', turned > 10 && turned < 16, true);

// a short quick flick is enough; the same distance done slowly is not
for (const [name, wait, want, far] of [['flick', 8, 1, 45], ['slow nudge', 120, 0, 45], ['tap that slips', 0, 0, 18]]) {
  const f = await p.locator('[data-face="3"]').boundingBox(); const fx = f.x + f.width / 2, fy = f.y + f.height / 2;
  await A.touch('touchStart', [{ x: fx, y: fy }]);
  for (let k = 9; k <= far; k += 9) { await A.touch('touchMove', [{ x: fx - k, y: fy }]); await p.waitForTimeout(wait); }
  await A.touch('touchEnd', []); await p.waitForTimeout(400);
  eq(name, await p.locator('.faceplate.slid').count(), want);
  if (want) { await A.swipe(3, 1); await p.waitForTimeout(100); }
}

// laying down keeps the round going
const shows = (sel) => p.locator(sel).evaluateAll((x) => x.map((e) => e.closest('.cell').dataset.seat).sort());
await A.act(1, 'Phase');
eq('a burst on that tile only', await shows('.burst'), ['1']);
eq('phase noted', await A.seat(1).locator('.ban.note').innerText(), '✓ Phase down');
eq('nothing scored', [await A.round(), await A.phases()], [1, [1, 1, 1, 1]]);
await p.waitForTimeout(3000); eq('the burst is cleared away', await shows('.burst'), []);
await A.menu('Undo'); await p.waitForTimeout(100); eq('undo takes it back without a show', [await A.seat(1).locator('.ban.note').count(), await shows('.burst, .flip')], [0, []]);
await A.act(1, 'Phase');

// two players can have their actions open at the same time
await A.swipe(0); await A.swipe(3);
eq('two tiles open at once', await p.locator('.faceplate.slid').evaluateAll((x) => x.map((e) => e.dataset.face).sort()), ['0', '3']);
await A.swipe(0, 1);
eq('one closed again', await p.locator('.faceplate.slid').evaluateAll((x) => x.map((e) => e.dataset.face)), ['3']);
await A.swipe(1);

// a skip: any corner of the target tile works
await A.swipe(0); await A.shot('07-actions');
await A.btn('Play a skip', A.seat(0)).tap(); await p.waitForTimeout(260);
await A.shot('08-pick-skip');
eq('choosing a skip closes every tile', await p.locator('.faceplate.slid').count(), 0);
const box = await A.seat(1).boundingBox();
await p.touchscreen.tap(box.x + 25, box.y + 25);
await A.shot('09-skipped');
eq('skipped', await A.seat(1).locator('.cover.sk em').innerText(), 'Skipped by Nora. Tap to clear');
await A.swipe(0);
eq('house limit of one skip', await A.btn('No skips left', A.seat(0)).isDisabled(), true);
await A.swipe(0, 1);

// Gus' seat (2) goes out: everyone else scores, and the skip stays for later
await A.act(2, 'Go out');
eq('scoring', [await A.round(), await p.locator('.fan').count()], [1, 3]);
await A.swipe(3, -1, '[data-seat="3"] .fan');
eq('hand swipes on the near side', await A.seat(3).locator('.strip').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41 < -40), true);
await A.swipe(0, -1, '[data-seat="0"] .fan');
eq('hand swipes on the far side', await A.seat(0).locator('.strip').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41 < -40), true);
// two players flick their hands at the same moment; each keeps gliding after the finger is gone, and no card gets picked
const stripX = (i) => A.seat(i).locator('.strip').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41);
const mid = async (i) => { const b = await A.seat(i).locator('.fan').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
for (const i of [1, 3]) { await A.swipe(i, 1, `[data-seat="${i}"] .fan`); await A.swipe(i, 1, `[data-seat="${i}"] .fan`); } await p.waitForTimeout(900);
const [m1, m3] = [await mid(1), await mid(3)]; const x0 = [await stripX(1), await stripX(3)];
const both = (k) => [{ x: m1.x + k, y: m1.y, id: 1 }, { x: m3.x - k, y: m3.y, id: 2 }]; // seat 1 sits opposite, so its own left is our right
await A.touch('touchStart', both(0)); for (let k = 10; k <= 80; k += 10) { await A.touch('touchMove', both(k)); await p.waitForTimeout(12); } await A.touch('touchEnd', []);
const x1 = [await stripX(1), await stripX(3)]; await p.waitForTimeout(250);
const x2 = [await stripX(1), await stripX(3)];
if (which === 'chromium') { // one mouse cannot swipe two hands
  eq('both hands moved with their fingers', x1.map((v, k) => v < x0[k] - 40), [true, true]);
  eq('and glide on', x2.map((v, k) => v < x1[k] - 15), [true, true]);
} else await A.swipe(3, -1, '[data-seat="3"] .fan', 40);
await p.touchscreen.tap(m3.x, m3.y); const x3 = await stripX(3); await p.waitForTimeout(400);
eq('a touch stops the glide', Math.abs(await stripX(3) - x3) < 1, true);
eq('without picking a card', await p.locator('.card.held').count(), 0);
await p.touchscreen.tap(m3.x, m3.y); await p.waitForTimeout(100);
eq('the next tap does pick one', await A.seat(3).locator('.card.held').count(), 1);
await A.btn('Take back', A.seat(3)).tap();
// at the far end, a wider screen must not leave a gap after the last card
for (let k = 0; k < 6; k++) await A.swipe(3, -1, '[data-seat="3"] .fan'); await p.waitForTimeout(1000);
const gap = () => A.seat(3).locator('.fan').evaluate((f) => { const s = f.firstElementChild; return Math.round(f.clientWidth - s.offsetWidth - new DOMMatrix(getComputedStyle(s).transform).m41); });
eq('swiped to the end', await gap(), 0);
const e3 = await mid(3); await A.touch('touchStart', [e3]); for (let k = 10; k <= 100; k += 10) await A.touch('touchMove', [{ x: e3.x - k, y: e3.y }]); await p.waitForTimeout(100);
eq('the end gives a little', await gap() > 20 && await gap() < 45, true);
await A.touch('touchEnd', []); await p.waitForTimeout(600); eq('and springs back', await gap(), 0);
await p.setViewportSize({ width: 1366, height: 820 }); await p.waitForTimeout(300);
eq('no gap on a wider screen', await gap(), 0);
await p.setViewportSize({ width: 1180, height: 700 }); await p.waitForTimeout(300);
eq('nor on a lower one', await gap(), 0);
await p.setViewportSize({ width: 1180, height: 820 }); await p.waitForTimeout(300);
// a mouse pressed on the edge of the cards and let go outside must not keep dragging them
const f3 = await A.seat(3).locator('.fan').boundingBox(), rest = await stripX(3);
await p.mouse.move(f3.x + 200, f3.y + 2); await p.mouse.down(); await p.mouse.move(f3.x + 200, f3.y - 20); await p.mouse.up();
await p.mouse.move(f3.x + 200, f3.y + 20); await p.mouse.move(f3.x + 320, f3.y + 20); await p.waitForTimeout(500);
eq('a released mouse moves nothing', Math.abs(await stripX(3) - rest) < 1, true);
await A.shot('10-scoring');
eq('phase stays visible while scoring', await A.phases(), [1, 1, 1, 1]);
for (const n of [0, 1, 2, 3]) await A.card(0, n); // one card of each color
eq('the count can be read on every card color', await A.seat(0).locator('.card i').evaluateAll((x) => x.map((e) => [e.textContent, getComputedStyle(e).color, getComputedStyle(e).backgroundColor])), Array(4).fill(['1', 'rgb(255, 255, 255)', 'rgb(27, 22, 38)']));
await A.shot('10b-counts');
for (let k = 0; k < 4; k++) await A.btn('Take back', A.seat(0)).tap();
await A.score(0, [1, 9, 10]);
await A.score(1, ['S', 'W']);
eq('waits for the last player', await A.round(), 1);
await p.waitForFunction(() => document.querySelectorAll('.fan').length === 1); // the last tap has landed
await p.reload(); await p.waitForSelector('#hub');
eq('refresh keeps half-scored round', [await A.round(), await p.locator('.fan').count()], [1, 1]);
await A.btn('Type it', A.seat(3)).tap();
for (const d of ['3', '5', '7']) await A.btn(d, A.seat(3)).tap();
await A.btn('Take back', A.seat(3)).tap();
eq('take back removes one digit', await A.seat(3).locator('.sum').innerText(), '35');
await A.btn('I phased', A.seat(3)).tap();
await A.btn('Done', A.seat(3)).tap();
eq('old phase turns into the new one, only for who made it', await p.locator('.flip').evaluateAll((x) => x.map((e) => [e.closest('.cell').dataset.seat, ...[...e.querySelectorAll('.hn .num')].map((q) => +q.textContent), e.querySelectorAll('i').length]).sort()), [['1', 1, 2, 1], ['2', 1, 2, 1], ['3', 1, 2, 1]]);
eq('round applied', [await A.round(), await A.totals(), await A.phases()], [2, [20, 40, 0, 35], [1, 2, 2, 2]]);
eq('skip is still there next round', await A.seat(1).locator('.cover.sk').count(), 1);
await A.seat(1).locator('.cover.sk').tap();
eq('skip cleared', await p.locator('.cover.sk').count(), 0);
eq('that tap went through while the show was still on', await p.locator('.flip').count(), 3);
await p.waitForTimeout(3000); eq('the show is over', await p.locator('.flip').count(), 0);
eq('no sound unless turned on', await p.evaluate(() => window.heard), { notes: 0, flicks: 0 });
eq('leader glows', await p.locator('.cell.lead').evaluateAll((x) => x.map((e) => e.dataset.seat)), ['2']);
eq('only the round card moves all the time', await p.evaluate(() => document.getAnimations().filter((a) => a.effect.getTiming().iterations === Infinity).map((a) => a.animationName)), ['turn']);

// undo steps back through all of it
await A.menu('Undo'); await A.menu('Undo');
eq('undo to before the last hand, typed number kept', [await A.round(), await p.locator('.pad').count(), await A.seat(3).locator('.sum').innerText()], [1, 1, '35']);
await A.btn('Done', A.seat(3)).tap();
await A.seat(1).locator('.cover.sk').tap();

// fix by hand, then edit round 1 and see both carried through
await A.act(0, 'Fix score');
await p.fill('#fix-total', '10'); await A.btn('Phase: more').tap(); await p.fill('#fix-note', 'miscounted');
await A.shot('11-fix');
await A.btn('Save').tap();
eq('fixed', [await A.totals(), await A.phases()], [[10, 40, 0, 35], [2, 2, 2, 2]]);
await A.menu('Rounds');
await A.btn('Edit round 1').tap();
await p.fill('#edit-1', '15'); await p.locator('.edit-row').nth(3).getByText('Phased').tap();
for (let k = 0; k < 2; k++) await p.locator('.edit-row').nth(0).getByText('Went out').tap();
eq('going out and back leaves phased alone', await p.locator('.edit-row').nth(0).getByText('Phased').getAttribute('aria-pressed'), 'false');
await p.locator('.edit-row').nth(2).getByText('Went out').tap();
await A.shot('12-edit-round');
await A.btn('Save round').tap();
await A.shot('13-rounds');
await A.close();
eq('edited', [await A.totals(), await A.phases()], [[10, 15, 0, 35], [2, 2, 2, 1]]);
await A.menu('House rules'); eq('own rules shown', await p.locator('.notes').innerText(), 'Wilds can be played as Skips'); await A.close();
await A.menu('Phases'); await A.shot('14-phases'); await A.close();

// offline: the app itself reloads, play goes on, and it syncs when the connection returns
await p.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.active);
await p.reload(); await p.waitForSelector('#hub');
cut();
await p.reload(); await p.waitForSelector('#hub');
await A.act(2, 'Go out'); await A.score(0, [1], true); await A.score(1, [2], true); await A.score(3, [3], true);
eq('played offline', [await A.round(), await A.totals(), await A.phases()], [3, [15, 20, 0, 40], [3, 3, 3, 2]]);

const B = await device('phone', 390, 844);
await B.p.goto(URL_);
await B.p.fill('#passcode', 'test cards'); await B.btn('Unlock').tap(); await B.p.waitForSelector('.sync.ok');
await B.btn('History').tap();
const going = await B.p.locator('.games b').innerText();
eq('the phone does not have the offline round yet', going === 'Round 3, still going', false);
await connect();
await p.evaluate(() => dispatchEvent(new Event('online')));
await p.waitForTimeout(1500);
await B.p.evaluate(() => dispatchEvent(new Event('online')));
await B.p.waitForFunction(() => document.querySelector('.games b')?.textContent === 'Round 3, still going'); passed++;

// sounds: turned on in the menu, a chime for a phase, a flick per card
const heard = () => p.evaluate(() => { const h = window.heard; window.heard = { notes: 0, flicks: 0 }; return h; });
await p.locator('#hub').tap(); await heard(); await A.btn('Sounds', p.locator('#menu')).tap(); await p.waitForFunction(() => window.heard.notes, null, { timeout: 4000 }).catch(() => {});
eq('sounds on, with a sample', [await A.btn('Sounds', p.locator('#menu')).getAttribute('aria-pressed'), await heard()], ['true', { notes: 3, flicks: 0 }]);
await A.btn('Close menu').tap();
await p.reload(); await p.waitForSelector('#hub'); // it is remembered

// last phase: two finish together, lowest total wins
await A.act(0, 'Phase'); await p.waitForFunction(() => window.heard.notes, null, { timeout: 4000 }).catch(() => {}); eq('chime', await heard(), { notes: 3, flicks: 0 });
await A.act(2, 'Go out'); await heard(); await A.score(0, [1]); await A.score(1, ['W']); await A.score(3, ['W', 'W']);
await p.waitForSelector('.podium'); await p.waitForTimeout(300);
eq('a flick per card, then the fanfare', await heard(), { notes: 9, flicks: 4 });
eq('no phase turns on a win', await p.locator('.flip').count(), 0);
eq('winner', await p.locator('dialog h2').first().innerText(), 'Gus wins!'.replace('Gus', await p.locator('.podium b').first().innerText()));
eq('winner has the lowest total', await p.locator('.podium li').first().locator('.num').innerText(), '0');
await p.waitForTimeout(900); await A.shot('15-winner');
await A.btn('See the rounds').tap(); await A.shot('16-log'); await A.close();
eq('round button label after the win', await p.locator('#hub').getAttribute('aria-label'), 'Round 3. Open the game menu');
await A.menu('Undo'); await A.btn('Done', A.seat(3)).tap();
await p.waitForSelector('.podium'); passed++; // the winner shows again after an undo
await A.btn('See the rounds').tap(); await A.close();
eq('no more actions after the win', await p.locator('.grip').count(), 0);
await A.menu('Home');
await p.waitForSelector('.sync.ok');
await A.btn('Stats').tap(); await p.waitForSelector('.matrix'); await A.shot('17-stats');
eq('stats', await p.locator('tbody').first().locator('tr').evaluateAll((x) => x.map((r) => [...r.children].map((c) => c.textContent))).then((r) => r.length), 4);
eq('skip matrix', await p.locator('.matrix tbody td').allInnerTexts().then((t) => t.filter((x) => +x > 0)), ['1']);
await A.btn('Back').tap(); await A.btn('History').tap(); await p.waitForSelector('.games'); await A.shot('18-history');

// random phases: lock, reroll one, save as favorite
await A.btn('Back').tap(); await A.btn('New game').tap();
await p.waitForSelector('.start');
eq('last setup is remembered', [await p.locator('.ptile[aria-pressed=true]').count(), await p.locator('.start').isEnabled()], [4, true]);
await A.btn('Random').tap();
for (let i = 0; i < 2; i++) await A.btn('Phases to play: more').tap();
const read = () => p.locator('.phase-list b').allInnerTexts();
const one = await read();
await A.btn('Lock phase 2').tap(); await A.btn('Reroll the unlocked ones').tap();
const two = await read();
eq('the locked phase stayed', [two.length, two[1]], [5, one[1]]);
await A.btn('Random').tap(); eq('tapping Random again changes nothing', await read(), two);
await A.btn('Reroll phase 4').tap();
const three = await read();
eq('only phase 4 rerolled', three.map((x, i) => x === two[i]), [true, true, true, false, true]);
await p.locator('.open-phase').nth(0).tap(); await p.selectOption('#part-0', 'colorRun');
for (let i = 0; i < 6; i++) { const more = p.getByRole('button', { name: 'Cards: more' }).first(); if (await more.isEnabled()) await more.tap(); }
await A.shot('19-phase-editor'); await A.btn('Use this phase').tap();
await A.btn('★ Save this list as a favorite').tap(); await p.fill('#phases-name', 'official');
eq('taken name', await A.btn('Save').isDisabled(), true);
await p.fill('#phases-name', 'Spicy'); await A.btn('Save').tap();
const spicy = await read();
await A.shot('20-random');
await A.btn('Official', p.locator('.tabs').first()).tap(); eq('back to official', (await read()).length, 10);
await A.btn('★ Spicy').tap(); eq('favorite comes back', await read(), spicy);

// the phone has it all, photo included, and can start its own game
await p.waitForTimeout(4500);
await B.p.evaluate(() => dispatchEvent(new Event('online'))); await B.p.waitForTimeout(800);
await B.shot('01-history');
await B.btn('Back').tap(); await B.p.waitForSelector('.home'); await B.shot('02-home'); await B.btn('Players').tap();
await B.p.waitForSelector('.ptile img'); passed++;
await B.shot('03-players'); await B.btn('Back').tap(); await B.btn('New game').tap(); await B.p.waitForSelector('.chip.saved');
eq('presets synced', await B.p.locator('.chip.saved button:first-child').allInnerTexts(), ['★ Spicy', '★ Family']);
for (const n of ['Nora', 'Theo', 'Mabel', 'Gus']) await B.p.locator('.ptile', { hasText: n }).tap();
await B.shot('04-new'); await B.p.locator('.start').tap(); await B.p.waitForSelector('#ready'); await B.shot('04b-seats');
const phonePlan = await places(B.p, '.place b'); await B.btn('Start').tap(); await B.p.waitForSelector('#hub'); eq('the same on an upright phone', await places(B.p, '.who b'), phonePlan); await B.shot('05-table');
eq('round card centered on an upright phone', await seam(B.p), [[true, true], [true, true]]);
await B.act(1, 'Go out'); await B.score(0, [1]); await B.shot('06-scoring');
await B.btn('Tap to score your hand', B.seat(2)).tap(); await B.p.waitForTimeout(100); await B.shot('07-hand');
eq('covered tiles are not drawn', await B.p.locator('.cell, .seam').evaluateAll((x) => x.filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => e.dataset.seat)), ['2']);
await B.btn('Back', B.seat(2)).tap();
eq('and come back', await B.p.locator('.cell, .seam').evaluateAll((x) => x.filter((e) => getComputedStyle(e).visibility === 'visible').length), 5);
await B.score(2, ['S']); await B.score(3, ['W']);
eq('phone round', [await B.round(), await B.totals()], [2, [5, 0, 15, 25]]);
await B.menu('Rounds'); await B.shot('08-rounds'); await B.close();
await B.act(0, 'Fix score'); await B.shot('09-fix'); await B.close();

console.log(`${passed} passed, ${failed} failed`);
cut();
await browser.close();
process.exit(failed ? 1 : 0);
