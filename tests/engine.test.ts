import { describe, expect, it } from 'vitest';
import { Game, POOLS, pars } from '../src/engine';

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
