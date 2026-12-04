import './style.css';
import { Game, POOLS, pars } from './engine';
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
let hideTimer = 0, cursor = -1;

function fit() {
  const P = game.P;
  const portrait = innerHeight > innerWidth;
  // on a tall screen, lay wide pools out tall instead
  const cols = portrait && P.cols > P.rows ? P.rows : P.cols;
  const rows = portrait && P.cols > P.rows ? P.cols : P.rows;
  const gap = Math.max(6, Math.min(12, Math.floor(Math.min(innerWidth, innerHeight) / 60)));
  const barH = 64, tipH = innerHeight > 500 ? 26 : 0;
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
    el.type = 'button'; el.className = 'card'; el.dataset.i = String(i);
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
}
/** After the tide swaps two cards, their pictures must swap too. */
function refaces(a: number, b: number) {
  for (const i of [a, b]) {
    (cells[i].querySelector('.face') as HTMLElement).innerHTML = svgOf(game.cards[i].kind);
    cells[i].classList.remove('tide'); void cells[i].offsetWidth; cells[i].classList.add('tide');
  }
}

function start(i: number) {
  idx = i;
  game = new Game(POOLS[i], (Math.random() * 1e9) | 0, CREATURES.length);
  clearTimeout(hideTimer); cursor = -1;
  resetStreak();
  hideAll();
  $('game').hidden = false;
  const p = pars(game.pairs);
  $('par').textContent = `★★★ ≤ ${p.three} · ★★ ≤ ${p.two}`;
  $('tip').textContent = POOLS[i].tide ? `The tide swaps two hidden cards every ${POOLS[i].tide} misses.` : 'Remember where each creature hides!';
  banner(`${i + 1}. ${POOLS[i].name}`);
  build(); paint();
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

function flip(i: number) {
  if (game.won || $('game').hidden) return;
  clearTimeout(hideTimer);
  game.flip(i);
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
  $('end-text').innerHTML = `${game.moves} moves (${game.misses} misses). ★★★ at ${p.three} or fewer, ★★ at ${p.two}.<br>` +
    (isBest ? (pb === undefined ? 'First clear!' : `New best! (was ${pb})`) : `Your best is ${pb} moves.`);
  if (isBest && pb !== undefined) setTimeout(() => sfx('best'), 400);
  const next = idx + 1 < POOLS.length;
  $('end-primary').textContent = next ? 'Next pool' : 'All pools';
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
  clearTimeout(hideTimer);
  $('game').hidden = true;
  const st = store.stars;
  $('stars-total').textContent = `★ ${st.reduce((a, x) => a + (x || 0), 0)}/${POOLS.length * 3}`;
  const cleared = st.filter(x => x > 0).length;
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
click('play', openPools);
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
  if (k in mv) {
    e.preventDefault();
    cursor = cursor < 0 ? 0 : Math.min(n - 1, Math.max(0, cursor + mv[k]));
    paint();
  } else if ((k === ' ' || k === 'enter') && cursor >= 0) { e.preventDefault(); flip(cursor); }
});

if (!localStorage.getItem('tidepeek.seenHow')) show('how'); else openMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

(window as unknown as Record<string, unknown>).__tide = {
  get game() { return game; },
  start,
  flip,
};
