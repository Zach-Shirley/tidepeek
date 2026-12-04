// Tidepeek rules: flip two cards at a time to find matching pairs of sea creatures.
// In tidal pools, every few misses the tide swaps two face-down cards.

export interface Pool { name: string; brief: string; cols: number; rows: number; tide: number }
export type CardState = 'down' | 'up' | 'matched';
export interface Card { kind: number; state: CardState }
export type Event =
  | { type: 'flip'; i: number }
  | { type: 'match'; a: number; b: number }
  | { type: 'miss'; a: number; b: number }
  | { type: 'hide'; a: number; b: number }
  | { type: 'tide'; a: number; b: number }
  | { type: 'win' };

export const POOLS: Pool[] = [
  { name: 'Shallows', brief: 'Six pairs to warm up.', cols: 4, rows: 3, tide: 0 },
  { name: 'Sandbar', brief: 'Eight pairs on the sand.', cols: 4, rows: 4, tide: 0 },
  { name: 'Kelp Corner', brief: 'Ten pairs hiding in the kelp.', cols: 5, rows: 4, tide: 0 },
  { name: 'Coral Shelf', brief: 'Twelve pairs. Keep your memory sharp.', cols: 6, rows: 4, tide: 0 },
  { name: 'Low Tide', brief: 'Every 3 misses, the tide swaps two hidden cards.', cols: 4, rows: 4, tide: 3 },
  { name: 'Rip Current', brief: 'The tide swaps cards every 2 misses.', cols: 5, rows: 4, tide: 2 },
  { name: 'Moon Pool', brief: 'Twelve pairs and a busy tide.', cols: 6, rows: 4, tide: 2 },
  { name: 'Deep Reef', brief: 'Fifteen pairs. The biggest pool of all.', cols: 6, rows: 5, tide: 3 },
];

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** Move targets for stars: about what a careful player with a good memory needs. */
export function pars(pairs: number) { return { three: Math.ceil(pairs * 1.75), two: Math.ceil(pairs * 2.5) }; }

export class Game {
  cards: Card[];
  moves = 0;          // pairs turned over
  misses = 0;
  matched = 0;
  open: number[] = [];  // face-up cards not yet matched (0, 1 or 2)
  won = false;
  events: Event[] = [];
  readonly pairs: number;
  private r: () => number;

  constructor(public P: Pool, seed = Date.now(), kinds = 15) {
    this.r = rng(seed);
    this.pairs = (P.cols * P.rows) / 2;
    // pick which creatures appear, then shuffle the deck
    const pool = Array.from({ length: kinds }, (_, i) => i);
    this.shuffle(pool);
    const deck = pool.slice(0, this.pairs).flatMap(k => [k, k]);
    this.shuffle(deck);
    this.cards = deck.map(kind => ({ kind, state: 'down' as CardState }));
  }
  private shuffle<T>(a: T[]) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } }

  /** Flip a card. If two mismatched cards are still showing, they turn back first. */
  flip(i: number) {
    if (this.won) return;
    const c = this.cards[i];
    if (!c || c.state !== 'down') return;
    if (this.open.length === 2) this.hide();
    c.state = 'up';
    this.open.push(i);
    this.events.push({ type: 'flip', i });
    if (this.open.length < 2) return;
    const [a, b] = this.open;
    this.moves++;
    if (this.cards[a].kind === this.cards[b].kind) {
      this.cards[a].state = this.cards[b].state = 'matched';
      this.open = [];
      this.matched++;
      this.events.push({ type: 'match', a, b });
      if (this.matched === this.pairs) { this.won = true; this.events.push({ type: 'win' }); }
    } else {
      this.misses++;
      this.events.push({ type: 'miss', a, b });
    }
  }
  /** Turn a showing mismatch back over (called after a short pause, or on the next flip). */
  hide() {
    if (this.open.length !== 2) return;
    const [a, b] = this.open;
    this.cards[a].state = this.cards[b].state = 'down';
    this.open = [];
    this.events.push({ type: 'hide', a, b });
    if (this.P.tide && this.misses > 0 && this.misses % this.P.tide === 0) this.tide();
  }
  /** The tide swaps two face-down cards (never ones you're looking at). */
  tide() {
    const down = this.cards.map((c, i) => (c.state === 'down' ? i : -1)).filter(i => i >= 0);
    if (down.length < 3) return;
    const a = down[Math.floor(this.r() * down.length)];
    let b = a;
    for (let t = 0; t < 20 && (b === a || this.cards[b].kind === this.cards[a].kind); t++) b = down[Math.floor(this.r() * down.length)];
    if (b === a || this.cards[b].kind === this.cards[a].kind) return;
    [this.cards[a], this.cards[b]] = [this.cards[b], this.cards[a]];
    this.events.push({ type: 'tide', a, b });
  }
  stars() {
    if (!this.won) return 0;
    const p = pars(this.pairs);
    return this.moves <= p.three ? 3 : this.moves <= p.two ? 2 : 1;
  }
  drain() { const e = this.events; this.events = []; return e; }
}
