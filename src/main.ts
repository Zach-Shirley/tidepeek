import './style.css';
import { Game, HELPERS, Helper, POOLS, pars } from './engine';
import { CREATURES, svgOf } from './creatures';
import { getPrefs, resetStreak, setMusic, setSfx, sfx, unlock } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const store = {
  get stars(): number[] { try { return JSON.parse(localStorage.getItem('tidepeek.stars') || '[]'); } catch { return []; } },
  set stars(v: number[]) { localStorage.setItem('tidepeek.stars', JSON.stringify(v)); },
  get best(): number[] { try { return JSON.parse(localStorage.getItem('tidepeek.best') || '[]'); } catch { return []; } },
  set best(v: number[]) { localStorage.setItem('tidepeek.best', JSON.stringify(v)); },
};

let idx = 0;
let game = new Game(POOLS[0], 1, CREATURES.length);
let cells: HTMLButtonElement[] = [];
let hideTimer = 0, cursor = -1, peekTimer = 0, fresh: Helper | null = null;

function fit() {
  const P = game.P;
  const portrait = innerHeight > innerWidth;
  // on a tall screen, lay wide pools out tall instead
  const cols = portrait && P.cols > P.rows ? P.rows : P.cols;
  const rows = portrait && P.cols > P.rows ? P.cols : P.rows;
  const gap = Math.max(6, Math.min(12, Math.floor(Math.min(innerWidth, innerHeight) / 60)));
  // the helpers sit under the cards, or up in the bar on a phone held sideways
  const low = innerHeight <= 500;
  if (low) document.querySelector('.bar')!.append($('tray')); else $('tip').before($('tray'));
  const barH = low ? 52 : portrait && innerWidth <= 600 ? 88 : 64, tipH = low ? 18 : 26 + 68;
  const availW = innerWidth - 20 - gap * (cols - 1);
  const availH = innerHeight - barH - tipH - 30 - gap * (rows - 1);
  // cards are 5:6 (w:h)
  const cw = Math.floor(Math.min(availW / cols, (availH / rows) * (5 / 6), 120));
  const b = $('board');
  b.style.setProperty('--cw', `${cw}px`);
  b.style.setProperty('--ch', `${Math.floor(cw * 1.2)}px`);
  b.style.setProperty('--gap', `${gap}px`);
  b.style.gridTemplateColumns = `repeat(${cols}, var(--cw))`;
  b.dataset.cols = String(cols);
}
window.addEventListener('resize', () => { if (!$('game').hidden) fit(); });

function build() {
  const b = $('board'); b.innerHTML = '';
  cells = game.cards.map((c, i) => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = game.P.helpers.some(h => HELPERS[h].kind === c.kind) ? 'card gold' : 'card'; el.dataset.i = String(i);
    el.innerHTML = `<span class="in"><span class="back"></span><span class="face">${svgOf(c.kind)}</span></span>`;
    el.setAttribute('aria-label', 'Hidden card');
    el.addEventListener('click', () => { unlock(); flip(i); });
    b.appendChild(el);
    return el;
  });
  fit();
}
function paint() {
  game.cards.forEach((c, i) => {
    const el = cells[i];
    el.classList.toggle('up', c.state === 'up');
    el.classList.toggle('matched', c.state === 'matched');
    el.classList.toggle('cursor', i === cursor);
    el.setAttribute('aria-label', c.state === 'down' ? 'Hidden card' : `${CREATURES[c.kind].name}${c.state === 'matched' ? ', matched' : ''}`);
  });
  $('moves').textContent = String(game.moves);
  $('pairs').textContent = `${game.matched}/${game.pairs}`;
  $('board').classList.toggle('aim', !!game.armed);
  tray();
}
function tray() {
  const html = game.P.helpers.map(h => {
    const H = HELPERS[h], st = game.ready.includes(h) ? 'ready' : game.used.includes(h) ? 'used' : 'wait';
    return `<button type="button" class="helper ${st}${game.armed === h ? ' armed' : ''}${fresh === h ? ' new' : ''}" data-h="${h}" ${st === 'ready' ? '' : 'disabled'} aria-label="${H.name}: ${H.does}${st === 'wait' ? ', match the pair to earn it' : st === 'used' ? ', used' : ''}">${svgOf(H.kind)}<span>${H.does}</span></button>`;
  }).join('');
  if ($('tray').dataset.sig !== html) { $('tray').innerHTML = html; $('tray').dataset.sig = html; }
}
$('tray').addEventListener('click', e => {
  const h = (e.target as HTMLElement).closest('button')?.dataset.h as Helper | undefined;
  if (h) useHelper(h);
});
function useHelper(h: Helper) {
  if ($('game').hidden || game.won) return;
  unlock(); clearTimeout(hideTimer); endPeek(); fresh = null;
  if (!game.use(h)) return;
  sfx('click');
  tip(game.armed === h || h === 'turtle' || h === 'whale' ? HELPERS[h].how : '');
  handle();
}
function endPeek() { clearTimeout(peekTimer); for (const c of cells) c.classList.remove('peek'); }
const tip = (text: string) => { $('tip').textContent = text || resting(); };
/** What the line under the cards says when nothing is going on: it teaches as you go. */
function resting() {
  if (game.armed) return HELPERS[game.armed].how;
  if (game.ready.length) { const H = HELPERS[game.ready[0]]; return `${H.name} is ready. Tap ${H.does} any time.`; }
  if (idx === 0 && !game.moves) return 'Turn over two cards. Find the pairs!';
  if (game.calm) return `The turtle is calming the tide: ${game.calm} more.`;
  if (game.P.tide) return `Every ${game.P.tide} misses, the tide swaps two cards.`;
  if (!game.used.length) return 'Match a gold card to win a helper.';
  return 'Fewer moves, more stars.';
}

/** After the tide swaps two cards, their pictures must swap too. */
function refaces(a: number, b: number) {
  for (const i of [a, b]) {
    (cells[i].querySelector('.face') as HTMLElement).innerHTML = svgOf(game.cards[i].kind);
    cells[i].classList.toggle('gold', game.P.helpers.some(h => HELPERS[h].kind === game.cards[i].kind));
    cells[i].classList.remove('tide'); void cells[i].offsetWidth; cells[i].classList.add('tide');
  }
}

function start(i: number) {
  idx = i;
  game = new Game(POOLS[i], (Math.random() * 1e9) | 0, CREATURES.length);
  clearTimeout(hideTimer); clearTimeout(peekTimer); cursor = -1; fresh = null;
  resetStreak();
  hideAll();
  $('game').hidden = false;
  const p = pars(game.pairs);
  $('par').textContent = `★★★ ≤ ${p.three} · ★★ ≤ ${p.two}`;
  tip('');
  $('pool-name').textContent = POOLS[i].name;
  build(); paint();
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); $('tip').classList.remove('under'); void $('tip').offsetWidth; $('tip').classList.add('under'); }

function flip(i: number) {
  if (game.won || $('game').hidden) return;
  clearTimeout(hideTimer); endPeek();
  if (game.armed === 'octopus') game.peek(i, Number($('board').dataset.cols)); else game.flip(i);
  tip('');
  handle();
}
function handle() {
  for (const e of game.drain()) {
    if (e.type === 'flip') sfx('flip');
    else if (e.type === 'match') sfx('match');
    else if (e.type === 'miss') {
      sfx('miss');
      for (const k of [e.a, e.b]) { cells[k].classList.remove('miss'); void cells[k].offsetWidth; cells[k].classList.add('miss'); }
      hideTimer = window.setTimeout(() => { game.hide(); handle(); }, 900);
    } else if (e.type === 'tide') { sfx('tide'); refaces(e.a, e.b); banner('The tide swapped two hidden cards!'); }
    else if (e.type === 'earn') { fresh = e.h; sfx('best'); tip(`New helper! Tap ${HELPERS[e.h].does} any time.`); }
    else if (e.type === 'peek') {
      sfx(e.h === 'whale' ? 'tide' : 'flip');
      for (const k of e.cards) cells[k].classList.add('peek');
      peekTimer = window.setTimeout(endPeek, e.h === 'whale' ? 1500 : 2000);
    } else if (e.type === 'fetch') { cells[e.i].classList.remove('fetched'); void cells[e.i].offsetWidth; cells[e.i].classList.add('fetched'); }
    else if (e.type === 'calm') { sfx('click'); banner(e.left ? 'The turtle kept the tide calm!' : 'Turtle\'s gone. The tide is back!'); tip(''); }
    else if (e.type === 'win') { setTimeout(() => sfx('win'), 300); setTimeout(finish, 900); }
  }
  paint();
}

function finish() {
  const s = game.stars();
  const all = store.stars; const prev = all[idx] || 0; all[idx] = Math.max(prev, s); store.stars = all;
  const bests = store.best; const pb = bests[idx]; const isBest = pb === undefined || game.moves < pb;
  if (isBest) { bests[idx] = game.moves; store.best = bests; }
  const p = pars(game.pairs);
  $('end-title').textContent = game.misses === 0 ? 'Perfect memory!' : s === 3 ? 'Brilliant!' : 'Pool cleared!';
  $('end-stars').innerHTML = '★'.repeat(s) + '<i>' + '★'.repeat(3 - s) + '</i>';
  $('end-text').innerHTML = `${game.moves} moves (${game.misses} ${game.misses === 1 ? 'miss' : 'misses'}). ★★★ at ${p.three} or fewer, ★★ at ${p.two}.<br>` +
    (isBest ? (pb === undefined ? 'First clear!' : `New best! (was ${pb})`) : `Your best is ${pb} moves.`);
  if (isBest && pb !== undefined) setTimeout(() => sfx('best'), 400);
  const next = idx + 1 < POOLS.length;
  $('end-primary').textContent = next ? 'Next pool' : 'All pools';
  $('end-secondary').hidden = !next;
  show('end');
}

// ---------- overlays ----------
const OVERLAYS = ['menu', 'pools', 'how', 'end'];
const anyOpen = () => OVERLAYS.some(o => !$(o).hidden);
function show(id: string) {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  if (id === 'end') (document.activeElement as HTMLElement | null)?.blur();
  else ($(id).querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
  ($(id).querySelector('.panel') as HTMLElement).scrollTop = 0;
}
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music)); $('music-btn').textContent = `♪ Music: ${p.music ? 'On' : 'Off'}`;
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); $('sfx-btn').textContent = `🔊 Sound: ${p.sfx ? 'On' : 'Off'}`;
}
function openMenu() {
  clearTimeout(hideTimer); clearTimeout(peekTimer);
  $('game').hidden = true;
  const st = store.stars;
  $('stars-total').textContent = `★ ${st.reduce((a, x) => a + (x || 0), 0)}/${POOLS.length * 3}`;
  const cleared = st.filter(x => x > 0).length;
  $('play').textContent = cleared ? `Play: ${POOLS[nextUp()].name}` : 'Play';
  $('records').textContent = cleared ? `${cleared} of ${POOLS.length} pools cleared` : '';
  syncToggles();
  show('menu');
}
function openPools() {
  $('game').hidden = true;
  const grid = $('pool-grid'); grid.innerHTML = '';
  const st = store.stars, best = store.best;
  POOLS.forEach((P, i) => {
    const b = document.createElement('button');
    b.className = 'level'; b.type = 'button';
    b.disabled = i > 0 && !st[i - 1] && !st[i];
    const s = st[i] || 0;
    const info = b.disabled ? `<span class="lock">🔒 Clear pool ${i}</span>` : `<span class="st">${'★'.repeat(s)}<i>${'★'.repeat(3 - s)}</i></span>`;
    b.innerHTML = `<b>${i + 1}</b><span>${P.name}</span><em>${(P.cols * P.rows) / 2} pairs · ${P.brief}</em>${info}${best[i] !== undefined && !b.disabled ? `<em>best ${best[i]} moves</em>` : ''}`;
    if (b.disabled) b.setAttribute('aria-label', `${P.name}, locked`);
    b.addEventListener('click', () => { unlock(); sfx('click'); start(i); });
    grid.appendChild(b);
  });
  show('pools');
}

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
/** The first pool still to clear, or the first without full stars. */
const nextUp = () => { const st = store.stars, a = POOLS.findIndex((_, i) => !st[i]), b = POOLS.findIndex((_, i) => st[i] < 3); return a >= 0 ? a : Math.max(0, b); };
click('play', () => start(nextUp()));
click('pools-btn', openPools);
click('pools-back', openMenu);
click('how-btn', () => show('how'));
click('how-close', () => { localStorage.setItem('tidepeek.seenHow', '1'); openMenu(); });
click('menu-btn', openMenu);
click('end-primary', () => (idx + 1 < POOLS.length ? start(idx + 1) : openPools()));
click('end-again', () => start(idx));
click('end-secondary', openPools);
$('music-btn').addEventListener('click', () => { unlock(); setMusic(!getPrefs().music); syncToggles(); });
$('sfx-btn').addEventListener('click', () => { unlock(); setSfx(!getPrefs().sfx); syncToggles(); sfx('click'); });

// ---------- keyboard ----------
window.addEventListener('keydown', e => {
  unlock();
  const k = e.key.toLowerCase();
  if (k === 'escape') {
    if (!$('how').hidden) { localStorage.setItem('tidepeek.seenHow', '1'); return openMenu(); }
    if (!$('pools').hidden) return openMenu();
    if (!$('game').hidden || !$('end').hidden) return openMenu();
    return;
  }
  if (!$('end').hidden) {
    if (k === 'enter' && document.activeElement === document.body) { e.preventDefault(); $('end-primary').click(); }
    return;
  }
  if (anyOpen() || $('game').hidden) return;
  const cols = Number($('board').dataset.cols || game.P.cols);
  const n = game.cards.length;
  const mv: Record<string, number> = { arrowleft: -1, arrowright: 1, arrowup: -cols, arrowdown: cols, a: -1, d: 1, w: -cols, s: cols };
  if (/^[1-4]$/.test(k)) { const h = game.P.helpers[Number(k) - 1]; if (h) useHelper(h); return; }
  if (k in mv) {
    e.preventDefault();
    cursor = cursor < 0 ? 0 : Math.min(n - 1, Math.max(0, cursor + mv[k]));
    paint();
  } else if ((k === ' ' || k === 'enter') && cursor >= 0) { e.preventDefault(); flip(cursor); }
});

openMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

(window as unknown as Record<string, unknown>).__tide = {
  get game() { return game; },
  start,
  flip,
  useHelper,
};
