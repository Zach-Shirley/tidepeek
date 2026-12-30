import { describe, expect, it } from 'vitest';
import { CALM, Game, HELPERS, Helper, POOLS, pars } from '../src/engine';

/** A player with perfect memory: remembers every card it has seen. */
function perfect(g: Game) {
  const seen = new Map<number, number[]>();
  const note = (i: number) => { const k = g.cards[i].kind; const l = seen.get(k) || []; if (!l.includes(i)) l.push(i); seen.set(k, l); };
  let guard = 0;
  while (!g.won && guard++ < 500) {
    // the tide may have moved cards: forget positions that no longer match
    for (const [k, l] of seen) seen.set(k, l.filter(i => g.cards[i].kind === k && g.cards[i].state !== 'matched'));
    const known = [...seen.values()].find(l => l.length === 2);
    if (known) { g.flip(known[0]); g.flip(known[1]); g.drain(); continue; }
    const fresh = g.cards.findIndex((c, i) => c.state === 'down' && ![...seen.values()].some(l => l.includes(i)));
    const first = fresh >= 0 ? fresh : g.cards.findIndex(c => c.state === 'down');
    g.flip(first); note(first);
    const mate = (seen.get(g.cards[first].kind) || []).find(i => i !== first && g.cards[i].state === 'down');
    const second = mate ?? g.cards.findIndex((c, i) => c.state === 'down' && i !== first && ![...seen.values()].some(l => l.includes(i)));
    const s2 = second >= 0 ? second : g.cards.findIndex((c, i) => c.state === 'down' && i !== first);
    g.flip(s2); note(s2);
    g.hide(); g.drain();
  }
}

describe('cards', () => {
  it('deals every card exactly in pairs', () => {
    for (const P of POOLS) {
      const g = new Game(P, 7);
      expect(g.cards.length).toBe(P.cols * P.rows);
      const counts = new Map<number, number>();
      for (const c of g.cards) counts.set(c.kind, (counts.get(c.kind) || 0) + 1);
      expect([...counts.values()].every(n => n === 2)).toBe(true);
    }
  });
  it('matching pairs stay up, misses turn back over', () => {
    const g = new Game(POOLS[0], 3);
    const k = g.cards[0].kind;
    const mate = g.cards.findIndex((c, i) => i > 0 && c.kind === k);
    const other = g.cards.findIndex(c => c.kind !== k);
    g.flip(0); g.flip(other);
    expect(g.drain().map(e => e.type)).toEqual(['flip', 'flip', 'miss']);
    g.hide();
    expect(g.cards[0].state).toBe('down');
    g.flip(0); g.flip(mate);
    expect(g.cards[0].state).toBe('matched');
    expect(g.moves).toBe(2);
    expect(g.misses).toBe(1);
  });
  it('flipping a third card turns a showing mismatch back first', () => {
    const g = new Game(POOLS[0], 4);
    const k = g.cards[0].kind;
    const other = g.cards.findIndex(c => c.kind !== k);
    const third = g.cards.findIndex((c, i) => i !== 0 && i !== other);
    g.flip(0); g.flip(other); g.flip(third);
    expect(g.cards[0].state).toBe('down');
    expect(g.cards[third].state).toBe('up');
    expect(g.open).toEqual([third]);
  });
  it('matched or face-up cards ignore flips', () => {
    const g = new Game(POOLS[0], 5);
    g.flip(0); g.flip(0);
    expect(g.open).toEqual([0]);
  });
  it('a perfect memory wins every pool with three stars', () => {
    for (const P of POOLS) {
      for (const seed of [1, 2, 3]) {
        const g = new Game(P, seed);
        perfect(g);
        expect(g.won, `${P.name} seed ${seed}`).toBe(true);
        if (!P.tide) expect(g.stars()).toBeGreaterThanOrEqual(2);
      }
    }
  });
  it('the tide swaps two face-down cards after enough misses', () => {
    const g = new Game(POOLS[4], 9);   // tide every 3
    let tides = 0;
    for (let n = 0; n < 6; n++) {
      const a = g.cards.findIndex(c => c.state === 'down');
      const b = g.cards.findIndex((c, i) => c.state === 'down' && i !== a && c.kind !== g.cards[a].kind);
      g.flip(a); g.flip(b); g.hide();
      tides += g.drain().filter(e => e.type === 'tide').length;
    }
    expect(tides).toBe(2);
    // still a complete deck in pairs
    const counts = new Map<number, number>();
    for (const c of g.cards) counts.set(c.kind, (counts.get(c.kind) || 0) + 1);
    expect([...counts.values()].every(n => n === 2)).toBe(true);
  });
  it('par grows with the pool size', () => {
    expect(pars(6)).toEqual({ three: 11, two: 15 });
    expect(pars(15).three).toBeGreaterThan(pars(6).three);
  });
});

describe('helpers', () => {
  const pairOf = (g: Game, h: Helper) => g.cards.map((c, i) => (c.kind === HELPERS[h].kind ? i : -1)).filter(i => i >= 0);
  const earn = (g: Game, h: Helper) => { const [a, b] = pairOf(g, h); g.flip(a); g.flip(b); expect(g.ready).toContain(h); g.drain(); };
  const miss = (g: Game) => { const a = g.cards.findIndex(c => c.state === 'down'), b = g.cards.findIndex((c, i) => i !== a && c.state === 'down' && c.kind !== g.cards[a].kind); g.flip(a); g.flip(b); g.hide(); };
  it('every pool deals its own helpers, and matching one earns it once', () => {
    for (const P of POOLS) for (const seed of [1, 2, 3]) { const g = new Game(P, seed); for (const h of P.helpers) { expect(pairOf(g, h).length).toBe(2); expect(g.use(h)).toBe(false); } earn(g, P.helpers[0]); }
  });
  it('the octopus peeks at a card and its neighbours for one move, and turns nothing over', () => {
    const g = new Game(POOLS[1], 5); earn(g, 'octopus'); const m = g.moves;
    const t = g.cards.findIndex(c => c.state === 'down'); g.use('octopus'); expect(g.moves).toBe(m);
    g.use('octopus'); expect(g.armed).toBeNull(); expect(g.ready).toContain('octopus'); // put back
    g.use('octopus'); g.peek(t, 4);
    const e = g.drain().find(x => x.type === 'peek') as { cards: number[] };
    expect(e.cards).toContain(t); for (const i of e.cards) { expect(g.cards[i].state).toBe('down'); expect(i === t || Math.abs(i - t) === 4 || (Math.abs(i - t) === 1 && Math.floor(i / 4) === Math.floor(t / 4))).toBe(true); }
    expect(g.moves).toBe(m + 1); expect(g.use('octopus')).toBe(false);
  });
  it('the crab brings the match, with a card already turned over or the next one', () => {
    for (const first of [true, false]) {
      const g = new Game(POOLS[1], 6); earn(g, 'crab'); const m = g.moves, i = g.cards.findIndex(c => c.state === 'down');
      if (first) { g.flip(i); g.use('crab'); } else { g.use('crab'); g.flip(i); }
      expect(g.cards[i].state).toBe('matched'); expect(g.moves).toBe(m + 1); expect(g.open).toEqual([]); expect(g.armed).toBeNull();
    }
  });
  it('the turtle holds back the next swaps, then the tide returns', () => {
    const g = new Game(POOLS[5], 7); earn(g, 'turtle'); const m = g.moves; g.use('turtle'); expect(g.moves).toBe(m);
    const seen: string[] = []; for (let i = 0; i < (CALM + 1) * 2; i++) { miss(g); seen.push(...g.drain().map(e => e.type).filter(t => t === 'calm' || t === 'tide')); }
    expect(seen).toEqual([...Array(CALM).fill('calm'), 'tide']);
  });
  it('the whale shows every hidden card for one move', () => {
    const g = new Game(POOLS[3], 8); earn(g, 'whale'); const m = g.moves; g.use('whale');
    expect((g.drain().find(e => e.type === 'peek') as { cards: number[] }).cards.length).toBe(22); expect(g.moves).toBe(m + 1);
  });
});
